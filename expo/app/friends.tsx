import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { type FriendsTab, PubgFriendsPanel } from "@/components/game/PubgFriendsPanel";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/supabase-auth";
import { space } from "@/lib/theme";

/**
 * PUBG-style Friends hub: Game Friends (online + Lobby squad invite), Add Friends (Search & Recommended), and Requests.
 */
export default function Friends() {
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();
  const { tab } = useLocalSearchParams<{ tab?: string }>();

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const initialTab: FriendsTab = tab === "add" || tab === "requests" ? tab : "friends";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Friends", headerBackTitle: "Lobby" }} />
      <View
        style={[
          readable,
          {
            flex: 1,
            width: "100%",
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
            paddingTop: space.stack,
            paddingBottom: insets.bottom + space.stack,
          },
        ]}
      >
        <PubgFriendsPanel initialTab={initialTab} />
      </View>
    </KeyboardAvoidingView>
  );
}
