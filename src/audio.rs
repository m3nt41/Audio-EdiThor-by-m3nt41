pub(crate) struct Audio {
    sample_rate: u32,
    pub(crate) channels: Vec<Vec<f32>>,
}

impl Audio {
    pub(crate) fn new(
        sample_rate: u32,
        frames: usize,
        channels: usize,
    ) -> Result<Self, &'static str> {
        if sample_rate == 0 || frames == 0 || !(1..=32).contains(&channels) {
            return Err("El audio tiene un formato inválido.");
        }
        let mut samples = Vec::with_capacity(channels);
        for _ in 0..channels {
            let mut channel = Vec::new();
            channel
                .try_reserve_exact(frames)
                .map_err(|_| "El audio supera la memoria disponible.")?;
            channel.resize(frames, 0.0);
            samples.push(channel);
        }
        Ok(Self {
            sample_rate,
            channels: samples,
        })
    }

    pub(crate) fn frames(&self) -> usize {
        self.channels[0].len()
    }

    pub(crate) fn trim(&mut self, start: usize, end: usize) -> Result<(), &'static str> {
        if start >= end || end > self.frames() {
            return Err("Selecciona un tramo válido.");
        }
        for channel in &mut self.channels {
            channel.copy_within(start..end, 0);
            channel.truncate(end - start);
        }
        Ok(())
    }

    pub(crate) fn peaks(&self, columns: usize) -> Vec<f32> {
        let frames = self.frames();
        let mut peaks = Vec::with_capacity(columns * 2);
        for column in 0..columns {
            let start = (column as u64 * frames as u64 / columns as u64) as usize;
            let next = ((column + 1) as u64 * frames as u64 / columns as u64) as usize;
            let end = next.max(start + 1);
            let (mut min, mut max) = (f32::INFINITY, f32::NEG_INFINITY);
            for channel in &self.channels {
                for &sample in &channel[start..end] {
                    min = min.min(sample);
                    max = max.max(sample);
                }
            }
            peaks.extend([min, max]);
        }
        peaks
    }

    pub(crate) fn wav(&self) -> Result<Vec<u8>, &'static str> {
        let channels = self.channels.len() as u16;
        let block_align = channels * 2;
        let byte_rate = self
            .sample_rate
            .checked_mul(u32::from(block_align))
            .ok_or("La frecuencia de muestreo supera el límite de WAV.")?;
        let data_len = self
            .frames()
            .checked_mul(usize::from(block_align))
            .and_then(|bytes| u32::try_from(bytes).ok())
            .ok_or("El audio supera el tamaño máximo de WAV.")?;
        let riff_len = data_len
            .checked_add(36)
            .ok_or("El audio supera el tamaño máximo de WAV.")?;
        let total_len = usize::try_from(u64::from(riff_len) + 8)
            .map_err(|_| "El audio supera el tamaño máximo de WAV.")?;
        let mut wav = Vec::new();
        wav.try_reserve_exact(total_len)
            .map_err(|_| "No hay memoria suficiente para exportar el WAV.")?;
        wav.extend(b"RIFF");
        wav.extend(riff_len.to_le_bytes());
        wav.extend(b"WAVEfmt ");
        wav.extend(16_u32.to_le_bytes());
        wav.extend(1_u16.to_le_bytes());
        wav.extend(channels.to_le_bytes());
        wav.extend(self.sample_rate.to_le_bytes());
        wav.extend(byte_rate.to_le_bytes());
        wav.extend(block_align.to_le_bytes());
        wav.extend(16_u16.to_le_bytes());
        wav.extend(b"data");
        wav.extend(data_len.to_le_bytes());

        for frame in 0..self.frames() {
            for channel in &self.channels {
                let sample = channel[frame].clamp(-1.0, 1.0);
                let scale = if sample < 0.0 { 32768.0 } else { 32767.0 };
                wav.extend(((sample * scale) as i16).to_le_bytes());
            }
        }
        Ok(wav)
    }
}

#[cfg(test)]
mod tests {
    use super::Audio;

    #[test]
    fn trims_the_same_frames_from_each_channel() {
        let mut audio = Audio::new(48_000, 4, 2).unwrap();
        audio.channels[0].copy_from_slice(&[0.0, 0.25, 0.5, 0.75]);
        audio.channels[1].copy_from_slice(&[0.0, -0.25, -0.5, -0.75]);
        assert!(audio.trim(2, 2).is_err());
        assert!(audio.trim(2, 5).is_err());
        assert_eq!(audio.frames(), 4);

        audio.trim(1, 3).unwrap();
        assert_eq!(audio.channels, [vec![0.25, 0.5], vec![-0.25, -0.5]]);
        assert_eq!(audio.peaks(1), [-0.5, 0.5]);
        assert_eq!(
            audio.peaks(4),
            [-0.25, 0.25, -0.25, 0.25, -0.5, 0.5, -0.5, 0.5]
        );
    }

    #[test]
    fn writes_stereo_pcm_in_frame_order_and_clamps_samples() {
        let mut audio = Audio::new(48_000, 2, 2).unwrap();
        audio.channels[0].copy_from_slice(&[1.5, -0.5]);
        audio.channels[1].copy_from_slice(&[-1.5, 0.5]);
        let wav = audio.wav().unwrap();

        assert_eq!(&wav[..12], b"RIFF,\0\0\0WAVE");
        assert_eq!(&wav[22..28], &[2, 0, 128, 187, 0, 0]);
        assert_eq!(&wav[32..44], b"\x04\0\x10\0data\x08\0\0\0");
        let samples: Vec<_> = wav[44..]
            .chunks_exact(2)
            .map(|bytes| i16::from_le_bytes([bytes[0], bytes[1]]))
            .collect();
        assert_eq!(samples, [32767, -32768, -16384, 16383]);
    }
}
