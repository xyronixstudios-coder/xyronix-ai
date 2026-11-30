# Xyronix AI
LM Studio tarzı, düşük donanım için hafif yerel LLM uygulaması. Motor: llama.cpp (llama-server), arayüz: Electron.

## Derleme (en kolay yol)
GitHub'a yükle -> Actions otomatik olarak llama.cpp'yi indirir ve **AppImage + deb + exe** üretir (Artifacts).

## Elle derleme
1. llama.cpp release'inden `llama-server` ve kütüphanelerini `bin/` klasörüne koy.
2. `npm i`
3. Linux: `npm run build:linux` (AppImage + deb) | Windows (Windows'ta): `npm run build:win` (exe)
Çalıştırmak için: `npm start`

## Terminal
`node cli.js list | pull xyronix-1a | chat xyronix-1a`  (npm i -g . sonrası `xyronix ...`)

## Düşük RAM ipuçları
0.5B/1.5B modelleri seç, bağlam 1024-2048 tut. Uygulama mmap, q8 KV cache ve küçük batch kullanır.

## Xyronix 1a
Şu an Qwen2.5-1.5B tabanlı bir hazır ayardır (özel sistem istemi). Kendi fine-tune'unu `.gguf` yapıp `models.json`'daki `xyronix-1a` girdisinin `file/url` alanına bağla.
