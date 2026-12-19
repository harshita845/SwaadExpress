// One boundary for the whole app: a crash in a screen shows a way back instead of a blank app.
import { Component } from "react";
import { View } from "react-native";
import { Button, Text } from "./index";
import { colors, slate } from "./theme";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    // Only the message: no data or tokens in the log.
    console.warn("[app] screen failed:", error?.message || String(error));
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: colors.page }}>
        <Text size={18} weight={700} align="center">Something went wrong</Text>
        <Text size={14} color={slate[600]} align="center">Please try again. If it keeps happening, close and open the app.</Text>
        <Button onPress={() => this.setState({ failed: false })}>Try again</Button>
      </View>
    );
  }
}
