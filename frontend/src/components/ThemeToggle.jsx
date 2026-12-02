import { Button } from "@heroui/react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../context/theme";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="flex items-center gap-1 rounded-full border border-default bg-surface p-1 shadow-sm"
    >
      <Button
        size="sm"
        variant={theme === "light" ? "primary" : "ghost"}
        isIconOnly
        aria-label="Light mode"
        title="Light mode"
        aria-pressed={theme === "light"}
        onPress={() => setTheme("light")}
      >
        <Sun className="size-4" aria-hidden />
      </Button>
      <Button
        size="sm"
        variant={theme === "dark" ? "primary" : "ghost"}
        isIconOnly
        aria-label="Dark mode"
        title="Dark mode"
        aria-pressed={theme === "dark"}
        onPress={() => setTheme("dark")}
      >
        <Moon className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
