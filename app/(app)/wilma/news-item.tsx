import { StateView, useNativeHeader, useTheme, type Theme } from "@/components/ui";
import { fetchNewsItem, WilmaNewsDetail } from "@/lib/wilma/graphqlClient";
import { wilmaPageErrorText } from "@/lib/wilma/wilmaErrors";
import { openExternalUrl } from "@/lib/openExternalUrl";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

// The page's colours come from the theme, so the document cannot drift from
// the native background the WebView sits on (`theme.bgFlat`) or from the
// app's one accent.
function documentHtml(body: string, theme: Theme): string {
  const background = theme.bgFlat;
  const foreground = theme.text;
  const border = theme.border;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>
    *{box-sizing:border-box} body{font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;font-size:16px;line-height:1.65;color:${foreground};background:${background};padding:20px 18px 40px;margin:0;overflow-wrap:anywhere}
    a{color:${theme.accent}} img{max-width:100%;height:auto} table{width:100%;border-collapse:collapse} td,th{padding:8px;border:1px solid ${border}}
    button,.noprint,nav,header,footer{display:none!important}
  </style></head><body>${body}</body></html>`;
}

export default function WilmaNewsItemScreen() {
  const theme = useTheme();
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const [detail, setDetail] = useState<WilmaNewsDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setError("Virheellinen tiedotteen tunniste.");
      return;
    }
    setError(null);
    fetchNewsItem(numericId)
      .then(setDetail)
      .catch((cause) => setError(wilmaPageErrorText(cause, "Tiedotteen lataaminen epäonnistui.")));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const header = useNativeHeader({
    title: detail?.title ?? title ?? "Tiedote",
    background: "flat",
    large: false,
  });

  return (
    <>
      <Stack.Screen options={header} />
      <View style={styles.body}>
        {!detail && !error ? (
          <StateView loading />
        ) : error ? (
          <StateView
            icon="error-outline"
            message={error}
            actionLabel="Yritä uudelleen"
            onAction={load}
          />
        ) : (
          <WebView
            source={{ html: documentHtml(detail?.htmlBody ?? "", theme) }}
            javaScriptEnabled={false}
            domStorageEnabled={false}
            style={[styles.web, { backgroundColor: theme.bgFlat }]}
            originWhitelist={["*"]}
            onShouldStartLoadWithRequest={(request) => {
              if (request.url === "about:blank" || request.url.startsWith("data:")) return true;
              if (request.url.startsWith("http://") || request.url.startsWith("https://")) {
                void openExternalUrl(request.url);
              }
              return false;
            }}
          />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  web: { flex: 1 },
});
