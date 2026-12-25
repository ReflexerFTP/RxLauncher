// Построчное чтение вывода игры и установщиков. Java 8 в русской Windows печатает в кодировке системы (cp1251), а не в UTF-8:
// обычное чтение строк на первом же таком символе завершалось ошибкой, и лог игры обрывался до конца сеанса
use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};

pub struct Lines<R> {
    reader: BufReader<R>,
    buffer: Vec<u8>,
}

impl<R: AsyncRead + Unpin> Lines<R> {
    pub fn new(stream: R) -> Self {
        Self { reader: BufReader::new(stream), buffer: Vec::new() }
    }

    // None — вывод закончился
    pub async fn next(&mut self) -> Option<String> {
        self.buffer.clear();
        match self.reader.read_until(b'\n', &mut self.buffer).await {
            Ok(0) | Err(_) => None,
            Ok(_) => {
                let mut end = self.buffer.len();
                if end > 0 && self.buffer[end - 1] == b'\n' {
                    end -= 1;
                }
                if end > 0 && self.buffer[end - 1] == b'\r' {
                    end -= 1;
                }
                Some(decode(&self.buffer[..end]))
            }
        }
    }
}

// UTF-8, а если это не он — кодировка системы (как печатает старая Java)
pub fn decode(bytes: &[u8]) -> String {
    match std::str::from_utf8(bytes) {
        Ok(text) => text.to_string(),
        Err(_) => decode_system(bytes).unwrap_or_else(|| String::from_utf8_lossy(bytes).into_owned()),
    }
}

#[cfg(windows)]
fn decode_system(bytes: &[u8]) -> Option<String> {
    #[link(name = "kernel32")]
    extern "system" {
        fn MultiByteToWideChar(code_page: u32, flags: u32, source: *const u8, source_len: i32, target: *mut u16, target_len: i32) -> i32;
    }
    const CP_ACP: u32 = 0;
    let length = i32::try_from(bytes.len()).ok().filter(|length| *length > 0)?;
    // Символов не больше, чем байтов: одного вызова достаточно
    let mut wide = vec![0u16; bytes.len()];
    let written = unsafe { MultiByteToWideChar(CP_ACP, 0, bytes.as_ptr(), length, wide.as_mut_ptr(), length) };
    (written > 0).then(|| String::from_utf16_lossy(&wide[..written as usize]))
}

#[cfg(not(windows))]
fn decode_system(_bytes: &[u8]) -> Option<String> {
    None
}
