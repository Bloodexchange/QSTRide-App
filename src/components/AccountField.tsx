import React from "react";
import { Pressable, TextInput, View, type TextInputProps } from "react-native";
import { T, usePalette } from "./ui";

export function AccountField({ label, value, onChange, password, creating, onSubmit, disabled, autoComplete }: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  password?: boolean;
  creating?: boolean;
  onSubmit?: () => void;
  disabled?: boolean;
  autoComplete?: TextInputProps["autoComplete"];
}) {
  const c = usePalette();
  const [show, setShow] = React.useState(false);
  return (
    <View style={{ gap: 7 }}>
      <T size={14} bold>{label}</T>
      <View style={{ flexDirection: "row", borderWidth: 1, borderColor: c.inputLine, borderRadius: 13 }}>
        <TextInput
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete ?? (password ? creating ? "new-password" : "current-password" : "username")}
          secureTextEntry={password && !show}
          editable={!disabled}
          value={value}
          maxLength={password ? 128 : 24}
          onChangeText={onChange}
          onSubmitEditing={onSubmit}
          returnKeyType={onSubmit ? "go" : "next"}
          style={{ color: c.ink, fontSize: 16, flex: 1, minWidth: 0, minHeight: 49, paddingHorizontal: 13 }}
        />
        {password && (
          <Pressable accessibilityRole="button" accessibilityLabel={show ? "Hide password" : "Show password"}
            onPress={() => setShow((visible) => !visible)}
            style={{ minWidth: 58, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
            <T bold size={13} style={{ color: c.accent }}>{show ? "Hide" : "Show"}</T>
          </Pressable>
        )}
      </View>
    </View>
  );
}
