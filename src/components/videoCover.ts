import { createVideoPlayer } from "expo-video";

export async function videoCover(uri: string) {
  const player = createVideoPlayer(uri);
  try {
    const [cover] = await player.generateThumbnailsAsync([0],{ maxWidth: 520, maxHeight: 360 });
    return cover;
  } finally { player.release(); }
}
