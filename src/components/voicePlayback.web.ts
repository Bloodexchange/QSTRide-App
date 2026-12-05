import React from "react";

const idle = { duration: 0, current: 0, playing: false };

export function useVoicePlayback(uri: string, autoPlay: boolean) {
  const media = React.useRef<HTMLAudioElement | null>(null);
  const [state,setState] = React.useState(idle);
  React.useEffect(() => {
    const audio = new Audio();
    media.current = audio;
    const update = () => setState({
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      current: audio.ended ? 0 : audio.currentTime,
      playing: !audio.paused && !audio.ended,
    });
    const events = ["loadedmetadata","durationchange","timeupdate","playing","pause","ended"];
    events.forEach((event) => audio.addEventListener(event,update));
    audio.preload = "metadata";
    audio.src = uri;
    if (autoPlay) void audio.play().catch(() => {});
    return () => {
      media.current = null;
      events.forEach((event) => audio.removeEventListener(event,update));
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  },[uri,autoPlay]);
  return {
    ...state,
    seek: (position: number) => {
      const audio = media.current;
      if (audio && audio.readyState >= 1) audio.currentTime = position;
    },
    toggle: () => {
      const audio = media.current;
      if (!audio) return;
      if (!audio.paused) audio.pause();
      else void audio.play().catch(() => {});
    },
  };
}
