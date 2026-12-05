const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

module.exports = ({ config }) => {
  const address = process.env.EXPO_PUBLIC_QSTRIDE_API_URL;
  const usb = process.env.QSTRIDE_ANDROID_USB === "1";
  if (process.env.QSTRIDE_GOOGLE_SERVICES_FILE) {
    config.android.googleServicesFile = process.env.QSTRIDE_GOOGLE_SERVICES_FILE;
  }
  if (usb && address !== "http://127.0.0.1:8787") {
    throw Error("The USB verification build requires EXPO_PUBLIC_QSTRIDE_API_URL=http://127.0.0.1:8787.");
  }
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    // Existing Android directories can still contain the remove markers from 0.3.
    for (const entry of manifest["uses-permission"] ?? []) {
      if (["android.permission.CAMERA", "android.permission.RECORD_AUDIO"].includes(entry.$["android:name"])
        && entry.$["tools:node"] === "remove") delete entry.$["tools:node"];
    }
    const application = manifest.application[0].$;
    const attribute = "android:networkSecurityConfig";
    if (usb) application[attribute] = "@xml/qstride_usb_network";
    else if (application[attribute] === "@xml/qstride_usb_network") delete application[attribute];
    return mod;
  });
  if (!usb) return config;
  return withDangerousMod(config, ["android", (mod) => {
    const xml = join(mod.modRequest.platformProjectRoot, "app", "src", "main", "res", "xml");
    mkdirSync(xml, { recursive: true });
    writeFileSync(join(xml, "qstride_usb_network.xml"), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true"><domain includeSubdomains="false">127.0.0.1</domain></domain-config>
</network-security-config>
`);
    return mod;
  }]);
};
