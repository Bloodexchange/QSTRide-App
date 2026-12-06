import React, { useMemo, useRef, useState } from "react";
import { Modal, View } from "react-native";
import {
  Map,
  Camera,
  GeoJSONSource,
  Layer,
  type CameraRef,
} from "@maplibre/maplibre-react-native";
import { RouteProps, lines, view } from "./mapData";
import { SafeAreaView } from "react-native-safe-area-context";
import { B, T, row, usePalette } from "./ui";
export default function RouteMap(props: RouteProps) {
  const camera = useRef<CameraRef>(null),
    [style, setStyle] = useState(false),
    [full, setFull] = useState(false),
    [failed, setFailed] = useState(false);
  const c = usePalette(),
    v = view(props),
    zoom = useRef(v.zoom),
    geometry = useMemo(() => lines(props.groups),[props.groups]);
  const content = (
    <View style={{ gap: 8, flex: full ? 1 : undefined }}>
      <Map
        mapStyle={
          "https://tiles.openfreemap.org/styles/" +
          (style ? "bright" : "liberty")
        }
        style={{ height: full ? undefined : 270, flex: full ? 1 : undefined }}
        onDidFailLoadingMap={() => setFailed(true)}
        onDidFinishLoadingMap={() => setFailed(false)}
      >
        <Camera ref={camera} initialViewState={v} />
        <GeoJSONSource data={geometry}>
          <Layer
            type="line"
            paint={{ "line-color": "#466400", "line-width": 5 }}
          />
        </GeoJSONSource>
        {props.live && (
          <GeoJSONSource
            data={{
              type: "Point",
              coordinates: [props.live.lon, props.live.lat],
            }}
          >
            <Layer
              type="circle"
              paint={{
                "circle-color": "#C5FF38",
                "circle-radius": 7,
                "circle-stroke-width": 3,
                "circle-stroke-color": "#151811",
              }}
            />
          </GeoJSONSource>
        )}
      </Map>
      <View style={row}>
        {[-1, 1].map((d) => (
          <B
            key={d}
            title={d > 0 ? "Zoom +" : "Zoom −"}
            onPress={() => {
              zoom.current = Math.max(1, Math.min(19, zoom.current + d));
              camera.current?.setStop({ zoom: zoom.current });
            }}
          />
        ))}
        <B
          title="Recenter"
          onPress={() => {
            zoom.current = v.zoom;
            camera.current?.setStop(v);
          }}
        />
        <B
          title={style ? "Bright" : "Liberty"}
          onPress={() => setStyle(!style)}
        />
        <B
          title={full ? "Close map" : "Full screen"}
          onPress={() => setFull(!full)}
        />
      </View>
      <T size={12} muted>
        {failed
          ? "Map unavailable. GPS can still record offline."
          : "Map tiles need internet. GPS records offline."}
      </T>
      <T size={12} muted>
        OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors
      </T>
    </View>
  );
  return full ? (
    <Modal onRequestClose={() => setFull(false)}>
      <SafeAreaView style={{ backgroundColor: c.bg, flex: 1, padding: 10 }}>
        {content}
      </SafeAreaView>
    </Modal>
  ) : (
    content
  );
}
