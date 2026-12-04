/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [{
      source: "/Rajani_Maski_AI_Solutions_Architect.pdf",
      destination: "/Rajani_Maski_AI_Search_Retrieval_Resume.pdf",
      permanent: true,
    }];
  },
  experimental: {
    // The native CPU runtime must load as Node code, outside webpack.
    serverComponentsExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
    outputFileTracingIncludes: {
      "/api/chat": ["./models/**/*", "./corpus/*.json"],
    },
    outputFileTracingExcludes: {
      // Vercel builds on Linux. Keep only the build platform's CPU binaries;
      // ONNX Runtime otherwise traces binaries for several operating systems.
      "/api/chat": ["darwin/arm64", "darwin/x64", "linux/arm64", "linux/x64", "win32/arm64", "win32/x64"]
        .filter((target) => target !== `${process.platform}/${process.arch}`)
        .map((target) => `./node_modules/onnxruntime-node/bin/napi-v3/${target}/**/*`),
    },
  },
};

export default nextConfig;
