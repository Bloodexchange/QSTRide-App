export function videoCover(uri: string): Promise<string> {
  return new Promise((resolve,reject) => {
    const video = document.createElement("video");
    const finish = (cover?: string) => {
      clearTimeout(timeout);
      video.onloadeddata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
      if (cover) resolve(cover);
      else reject(Error("Video cover unavailable."));
    };
    const timeout = setTimeout(() => finish(),10_000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = () => finish();
    video.onloadeddata = () => {
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1,520 / video.videoWidth,360 / video.videoHeight);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const context = canvas.getContext("2d");
        if (!context || !canvas.width || !canvas.height) return finish();
        context.drawImage(video,0,0,canvas.width,canvas.height);
        finish(canvas.toDataURL("image/jpeg",0.8));
      } catch { finish(); }
    };
    video.src = uri;
  });
}
