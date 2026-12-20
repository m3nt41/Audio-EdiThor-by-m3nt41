mod audio;

#[cfg(target_arch = "wasm32")]
mod browser {
    use crate::audio::Audio;
    use js_sys::Float32Array;
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub struct AudioClip(Audio);

    #[wasm_bindgen]
    impl AudioClip {
        #[wasm_bindgen(constructor)]
        pub fn new(sample_rate: u32, frames: usize, channels: usize) -> Result<AudioClip, JsError> {
            Audio::new(sample_rate, frames, channels)
                .map(AudioClip)
                .map_err(JsError::new)
        }

        pub fn set_channel(&mut self, index: usize, data: &Float32Array) -> Result<(), JsError> {
            let channel = self
                .0
                .channels
                .get_mut(index)
                .ok_or_else(|| JsError::new("Canal inválido."))?;
            if channel.len() != data.length() as usize {
                return Err(JsError::new("La longitud del canal no coincide."));
            }
            data.copy_to(channel);
            Ok(())
        }

        pub fn copy_channel_to(&self, index: usize, target: &Float32Array) -> Result<(), JsError> {
            let segments = self
                .0
                .channel_segments(index)
                .ok_or_else(|| JsError::new("Canal inválido."))?;
            if target.length() as usize != self.0.frames() {
                return Err(JsError::new("La longitud del canal no coincide."));
            }
            let mut start = 0;
            for samples in segments {
                let end = start + samples.len() as u32;
                target.subarray(start, end).copy_from(samples);
                start = end;
            }
            Ok(())
        }

        #[wasm_bindgen(getter)]
        pub fn frames(&self) -> usize {
            self.0.frames()
        }

        pub fn trim(&mut self, start: usize, end: usize) -> Result<(), JsError> {
            self.0.trim(start, end).map_err(JsError::new)
        }

        pub fn delete_selection(&mut self, start: usize, end: usize) -> Result<(), JsError> {
            self.0.delete(start, end).map_err(JsError::new)
        }

        #[wasm_bindgen(getter)]
        pub fn can_undo(&self) -> bool {
            self.0.can_undo()
        }

        pub fn undo(&mut self) -> bool {
            self.0.undo()
        }

        pub fn fade(&mut self, start: usize, end: usize, fade_in: bool) -> Result<(), JsError> {
            self.0.fade(start, end, fade_in).map_err(JsError::new)
        }

        pub fn normalize(&mut self) -> Result<bool, JsError> {
            self.0.normalize().map_err(JsError::new)
        }

        pub fn gain(&mut self, start: usize, end: usize, db: f32) -> Result<usize, JsError> {
            self.0.gain(start, end, db).map_err(JsError::new)
        }

        pub fn peaks(&self, columns: usize, start: usize, end: usize) -> Result<Vec<f32>, JsError> {
            if start >= end || end > self.0.frames() {
                return Err(JsError::new("Vista de onda inválida."));
            }
            Ok(self.0.peaks(columns, start, end))
        }

        pub fn wav(&self) -> Result<Vec<u8>, JsError> {
            self.0.wav().map_err(JsError::new)
        }
    }
}
