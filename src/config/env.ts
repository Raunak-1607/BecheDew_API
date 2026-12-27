import "dotenv/config";

const getEnvValue = (key: string) => process.env[key]?.trim();

export const getGeminiKey = () => ({
  gemini_api_key: getEnvValue("GEMINI_API_KEY"),
  gemini_model: getEnvValue("GEMINI_AI_MODEL") || "gemini-3.1-flash-lite",
});
