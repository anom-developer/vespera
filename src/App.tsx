import { getWindowLabel } from "./api";
import { HudWindow } from "./components/HudWindow";
import { MainWindow } from "./components/MainWindow";
import { ToastWindow } from "./components/ToastWindow";

export function App() {
  const label = getWindowLabel();

  if (label === "hud") {
    return <HudWindow />;
  }
  if (label === "toast") {
    return <ToastWindow />;
  }
  return <MainWindow />;
}

export default App;
