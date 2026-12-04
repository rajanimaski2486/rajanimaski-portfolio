# Bundled local embeddings

The application uses `Xenova/all-MiniLM-L6-v2`, an ONNX conversion of
`sentence-transformers/all-MiniLM-L6-v2` by the Sentence Transformers authors
(Apache-2.0; see `LICENSE.txt`).

Source: https://huggingface.co/Xenova/all-MiniLM-L6-v2

The exact revision and SHA-256 checksums are pinned in
`src/lib/rag/local-model.mjs`. The quantized model is about 23 MB. These assets
must be committed with the application so Vercel builds and queries work without
downloading models. Keep this directory outside `public` and the client bundle.

`npm run model:download` explicitly downloads/verifies these assets. Normal
builds only verify them, and runtime model downloads and caches are disabled.
The embedding model and generated index must change together.

The model supplies embeddings only. Routing and answer generation still use the
configured NIM/OpenAI provider. No image-processing APIs are exposed by the local
embedding adapter, despite the shared runtime including image dependencies.
