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

        pub fn channel(&self, index: usize) -> Result<Float32Array, JsError> {
            self.0
                .channels
                .get(index)
                .map(|channel| Float32Array::from(channel.as_slice()))
                .ok_or_else(|| JsError::new("Canal inválido."))
        }

        #[wasm_bindgen(getter)]
        pub fn frames(&self) -> usize {
            self.0.frames()
        }

        pub fn trim(&mut self, start: usize, end: usize) -> Result<(), JsError> {
            self.0.trim(start, end).map_err(JsError::new)
        }

        pub fn peaks(&self, columns: usize) -> Vec<f32> {
            self.0.peaks(columns)
        }

        pub fn wav(&self) -> Result<Vec<u8>, JsError> {
            self.0.wav().map_err(JsError::new)
        }
    }
}
