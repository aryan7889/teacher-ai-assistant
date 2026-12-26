/** Practice mode is the default, so nothing spends Sarvam credits until it is turned off. */
export const practiceMode = () => process.env.MOCK_MODE?.trim().toLowerCase() !== "false";
export const dataFolder = () => process.env.DATA_DIR || "data";
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
