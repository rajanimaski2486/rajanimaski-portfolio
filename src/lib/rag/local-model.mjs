// Update the model and regenerate corpus/local-index.json together.
export const LOCAL_MODEL = Object.freeze({
  id: "Xenova/all-MiniLM-L6-v2",
  revision: "751bff37182d3f1213fa05d7196b954e230abad9",
  dimension: 384,
  dtype: "q8",
  pooling: "mean",
  normalize: true,
  maxTokens: 256,
  documentFormat: "source-title-section-tags-text-v1",
});

const TOPICS = {
  projects: "Projects by Rajani Maski",
  resume: "Rajani Maski resume and work experience",
  talks: "Conference talks and writing by Rajani Maski",
  about: "Rajani Maski personal interests",
  courses: "Rajani Maski courses and certifications",
};

/** @param {import('./types').Chunk} chunk */
export function documentText(chunk) {
  return `${TOPICS[chunk.source_type]}: ${chunk.title} (${chunk.section}). ${(chunk.tags ?? []).join(", ")}\n${chunk.text}`;
}

export const MODEL_FILES = Object.freeze({
  "config.json": "7135149f7cffa1a573466c6e4d8423ed73b62fd2332c575bf738a0d033f70df7",
  "tokenizer.json": "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
  "tokenizer_config.json": "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
  "special_tokens_map.json": "b6d346be366a7d1d48332dbc9fdf3bf8960b5d879522b7799ddba59e76237ee3",
  "onnx/model_quantized.onnx": "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
});
