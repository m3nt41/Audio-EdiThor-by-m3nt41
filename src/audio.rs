use std::{collections::VecDeque, ops::Range};

const MAX_UNDO: usize = 20;

struct Timeline {
    frames: usize,
    ranges: Vec<Range<usize>>,
}

impl Timeline {
    fn source_ranges(&self, selection: Range<usize>) -> impl Iterator<Item = Range<usize>> + '_ {
        self.ranges
            .iter()
            .scan(0, move |offset, range| {
                if *offset >= selection.end {
                    return None;
                }
                let start = *offset;
                *offset += range.len();
                Some((start, range))
            })
            .filter_map(move |(offset, range)| {
                let start = selection.start.saturating_sub(offset);
                let end = selection.end.saturating_sub(offset).min(range.len());
                (start < end).then(|| range.start + start..range.start + end)
            })
    }
}

pub(crate) struct Audio {
    sample_rate: u32,
    pub(crate) channels: Vec<Vec<f32>>,
    timeline: Timeline,
    history: VecDeque<Timeline>,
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
            timeline: Timeline {
                frames,
                ranges: std::iter::once(0..frames).collect(),
            },
            history: VecDeque::with_capacity(MAX_UNDO),
        })
    }

    pub(crate) fn frames(&self) -> usize {
        self.timeline.frames
    }

    pub(crate) fn trim(&mut self, start: usize, end: usize) -> Result<(), &'static str> {
        self.validate_selection(start, end)?;
        if end - start != self.frames() {
            let ranges = self.timeline.source_ranges(start..end).collect();
            self.edit(Timeline {
                frames: end - start,
                ranges,
            });
        }
        Ok(())
    }

    pub(crate) fn delete(&mut self, start: usize, end: usize) -> Result<(), &'static str> {
        self.validate_selection(start, end)?;
        let frames = self.frames() - (end - start);
        if frames == 0 {
            return Err("Deja al menos una muestra fuera de la selección.");
        }
        let ranges = self
            .timeline
            .source_ranges(0..start)
            .chain(self.timeline.source_ranges(end..self.frames()))
            .collect();
        self.edit(Timeline { frames, ranges });
        Ok(())
    }

    fn validate_selection(&self, start: usize, end: usize) -> Result<(), &'static str> {
        if start >= end || end > self.frames() {
            return Err("Selecciona un tramo válido.");
        }
        Ok(())
    }

    fn edit(&mut self, timeline: Timeline) {
        if self.history.len() == MAX_UNDO {
            self.history.pop_front();
        }
        self.history
            .push_back(std::mem::replace(&mut self.timeline, timeline));
    }

    pub(crate) fn can_undo(&self) -> bool {
        !self.history.is_empty()
    }

    pub(crate) fn undo(&mut self) -> bool {
        let Some(previous) = self.history.pop_back() else {
            return false;
        };
        self.timeline = previous;
        true
    }

    pub(crate) fn channel_segments(&self, index: usize) -> Option<impl Iterator<Item = &[f32]>> {
        let channel = self.channels.get(index)?;
        Some(
            self.timeline
                .ranges
                .iter()
                .map(|range| &channel[range.clone()]),
        )
    }

    pub(crate) fn peaks(&self, columns: usize) -> Vec<f32> {
        let frames = self.frames();
        let mut peaks = Vec::with_capacity(columns * 2);
        for column in 0..columns {
            let start = (column as u64 * frames as u64 / columns as u64) as usize;
            let next = ((column + 1) as u64 * frames as u64 / columns as u64) as usize;
            let end = next.max(start + 1);
            let (mut min, mut max) = (f32::INFINITY, f32::NEG_INFINITY);
            for range in self.timeline.source_ranges(start..end) {
                for channel in &self.channels {
                    for &sample in &channel[range.clone()] {
                        min = min.min(sample);
                        max = max.max(sample);
                    }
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

        for range in &self.timeline.ranges {
            for frame in range.clone() {
                for channel in &self.channels {
                    let sample = channel[frame].clamp(-1.0, 1.0);
                    let scale = if sample < 0.0 { 32768.0 } else { 32767.0 };
                    wav.extend(((sample * scale) as i16).to_le_bytes());
                }
            }
        }
        Ok(wav)
    }
}

#[cfg(test)]
mod tests {
    use super::{Audio, MAX_UNDO};

    #[test]
    fn trims_the_same_frames_from_each_channel() {
        let mut audio = Audio::new(48_000, 4, 2).unwrap();
        audio.channels[0].copy_from_slice(&[0.0, 0.25, 0.5, 0.75]);
        audio.channels[1].copy_from_slice(&[0.0, -0.25, -0.5, -0.75]);
        assert!(audio.trim(2, 2).is_err());
        assert!(audio.trim(2, 5).is_err());
        assert_eq!(audio.frames(), 4);

        audio.trim(1, 3).unwrap();
        assert_eq!(
            audio
                .channel_segments(0)
                .unwrap()
                .flatten()
                .copied()
                .collect::<Vec<_>>(),
            [0.25, 0.5]
        );
        assert_eq!(
            audio
                .channel_segments(1)
                .unwrap()
                .flatten()
                .copied()
                .collect::<Vec<_>>(),
            [-0.25, -0.5]
        );
        assert_eq!(audio.peaks(1), [-0.5, 0.5]);
        assert_eq!(
            audio.peaks(4),
            [-0.25, 0.25, -0.25, 0.25, -0.5, 0.5, -0.5, 0.5]
        );
    }

    #[test]
    fn cuts_across_a_join_and_restores_stereo_samples_in_reverse_order() {
        let mut audio = Audio::new(48_000, 6, 2).unwrap();
        audio.channels[0].copy_from_slice(&[0.0, 0.125, 0.25, 0.375, 0.5, 0.625]);
        audio.channels[1].copy_from_slice(&[0.0, -0.125, -0.25, -0.375, -0.5, -0.625]);
        let original = audio.wav().unwrap();
        let source = audio.channels[0].as_ptr();

        assert!(audio.delete(0, 6).is_err());
        assert!(!audio.can_undo());
        audio.delete(2, 4).unwrap();
        assert_eq!(audio.frames(), 4);
        assert_eq!(audio.peaks(2), [-0.125, 0.125, -0.625, 0.625]);
        let deleted = audio.wav().unwrap();
        assert_eq!(
            &deleted[44..],
            [&original[44..52], &original[60..68]].concat()
        );

        audio.trim(1, 3).unwrap();
        assert_eq!(
            &audio.wav().unwrap()[44..],
            [&original[48..52], &original[60..64]].concat()
        );
        assert_eq!(audio.channels[0].as_ptr(), source);
        assert!(audio.undo());
        assert_eq!(audio.wav().unwrap(), deleted);
        assert!(audio.undo());
        assert_eq!(audio.wav().unwrap(), original);
        assert!(!audio.undo());
    }

    #[test]
    fn keeps_twenty_steps_without_copying_source_audio() {
        let mut audio = Audio::new(48_000, 100, 1).unwrap();
        let source = audio.channels[0].as_ptr();
        for _ in 0..MAX_UNDO + 3 {
            audio.delete(1, 2).unwrap();
        }
        assert_eq!(audio.history.len(), MAX_UNDO);
        assert_eq!(audio.channels[0].as_ptr(), source);
        while audio.undo() {}
        assert_eq!(audio.frames(), 97);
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
