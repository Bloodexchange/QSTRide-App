import React from "react";
import { Modal, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import { B, Card, T } from "./ui";
import { clock } from "../domain/model";
import type { MediaKind } from "../domain/social";
import { useVoicePlayback } from "./voicePlayback";

export function MediaPlayback({ kind, uri, close }: { kind: MediaKind; uri: string; close: () => void }) {
  const height = Math.min(360,useWindowDimensions().height * 0.57);
  return <Modal animationType="fade" visible transparent onRequestClose={close}>
    <SafeAreaView style={{ flex: 1, padding: 18, justifyContent: "center", backgroundColor: "#000000B3" }}>
      <View style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}>
        <Card>
          <T size={21} bold>{kind === "voice" ? "Voice message" : "Video message"}</T>
          {kind === "voice" ? <VoicePlayback uri={uri} /> : <VideoPlayback uri={uri} height={height} />}
          <B title="Close preview" onPress={close} />
        </Card>
      </View>
    </SafeAreaView>
  </Modal>;
}

function VoicePlayback({ uri }: { uri: string }) {
  const player = useVoicePlayback(uri,false);
  return <>
    <T muted>{clock(player.current)} · {clock(player.duration)}</T>
    <B title={player.playing ? "Pause recording playback" : "Play voice message"} active onPress={player.toggle} />
  </>;
}

function VideoPlayback({ uri, height }: { uri: string; height: number }) {
  const player = useVideoPlayer(uri);
  return <VideoView player={player} nativeControls fullscreenOptions={{ enable: true }} surfaceType="textureView"
    style={{ width: "100%", height, borderRadius: 12, backgroundColor: "#080809" }} />;
}
