import type { Venue } from "../venue";
import type { PlaybackEngine } from "./playback";

/** Integration point for the simulation developer. Do not silently substitute
 * the scripted renderer fixture for a real project engine.
 */
export const createProjectEngine: (venue: Venue) => PlaybackEngine | null = () => null;
