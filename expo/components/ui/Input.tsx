import { SymbolView } from "expo-symbols";
import { type Ref, useState } from "react";
import { Pressable, TextInput, type TextInputInstance, type TextInputProps, View } from "react-native";

import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

interface InputProps extends TextInputProps {
  className?: string;
  translucent?: boolean;
  ref?: Ref<TextInputInstance>;
}

export function Input({ className, translucent, ref, ...props }: InputProps) {
  return (
    <TextInput
      ref={ref}
      className={cn(
        translucent
          ? "min-h-[44px] border-b border-foreground/35 bg-transparent px-1 py-3 text-base text-foreground placeholder:text-foreground/65"
          : "min-h-[44px] rounded-control bg-input px-4 py-3 text-base text-foreground placeholder:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Password input with an accessible eye button to toggle masked vs. visible typing.
 */
export function PasswordInput({ className, translucent, ref, ...props }: Omit<InputProps, "secureTextEntry">) {
  const [visible, setVisible] = useState(false);
  const c = useThemeColors();

  return (
    <View
      className={cn(
        "min-h-[44px] flex-row items-center pr-1",
        translucent ? "border-b border-foreground/35 bg-transparent" : "rounded-control bg-input pr-2",
        className,
      )}
    >
      <TextInput
        ref={ref}
        secureTextEntry={!visible}
        className={cn(
          "flex-1 py-3 text-base text-foreground",
          translucent ? "px-1 placeholder:text-foreground/65" : "px-4 placeholder:text-muted-foreground",
        )}
        {...props}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? "Hide password" : "Show password"}
        onPress={() => setVisible((prev) => !prev)}
        hitSlop={8}
        className="min-h-[40px] min-w-[40px] items-center justify-center rounded-control active:opacity-60"
      >
        <SymbolView
          {...symbolProps(visible ? "eye.slash" : "eye")}
          size={20}
          tintColor={translucent ? c.foreground : c.mutedForeground}
        />
      </Pressable>
    </View>
  );
}
