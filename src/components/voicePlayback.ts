import React from "react";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

export function useVoicePlayback(uri: string, autoPlay: boolean) {
  const player = useAudioPlayer(uri,{ updateInterval: 100 });
  const state = useAudioPlayerStatus(player);
  const started = React.useRef(false);
  React.useEffect(() => {
    if (autoPlay && state.isLoaded && !started.current) {
      started.current = true;
      player.play();
    }
  },[autoPlay,player,state.isLoaded]);
  return {
    duration: state.duration,
    current: state.didJustFinish ? 0 : state.currentTime,
    playing: state.playing,
    seek: (position: number) => void player.seekTo(position).catch(() => {}),
    toggle: () => {
      if (state.playing) player.pause();
      else if (state.didJustFinish || (state.duration > 0 && state.currentTime >= state.duration))
        void player.seekTo(0).then(() => player.play()).catch(() => {});
      else player.play();
    },
  };
}
