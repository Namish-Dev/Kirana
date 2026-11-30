export const LLM_API_KEY = import.meta.env.VITE_LLM_API_KEY as string | undefined;
export const LLM_MODEL = (import.meta.env.VITE_LLM_MODEL as string | undefined) || "claude-opus-5-5";
export const llmEnabled = () => !!LLM_API_KEY;
export const llmModel = () => LLM_MODEL;
