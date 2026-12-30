import { get } from '../editor/store.js';
const B = window.BABYLON;

// Built-in copies keep the game playable if the JSON files cannot be fetched.
export async function loadJson(url, fallback) {
  const custom = url.match(/tracks\/(custom-[^/]+)\//);
  if (custom) return get(custom[1]) || fallback;
  try {
    const response = await fetch(url);
    if (response.ok) return await response.json();
  } catch (err) { console.warn(url, err); }
  return fallback;
}

// Returns null when there is no model or it fails, so the caller can use a fallback.
export async function loadModel(folder, file, scene) {
  if (!file) return null;
  try {
    return await B.SceneLoader.LoadAssetContainerAsync(folder, file, scene);
  } catch (err) {
    console.warn(`Model ${folder}${file} failed to load`, err);
    return null;
  }
}
