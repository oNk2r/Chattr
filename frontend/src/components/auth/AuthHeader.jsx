import { APP_NAME, AppLogo } from "../AppLogo";
import { ThemePresetPicker } from "../ThemePresetPicker";
import { ThemeToggle } from "../ThemeToggle";
import { WallpaperPicker } from "../WallpaperPicker";

function AuthHeader() {
  return (
    <header className="sticky top-0 z-10 flex shrink-0 items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur-md">
      <div className="flex flex-1 items-center gap-2.5 px-1">
        <AppLogo size={38} className="size-9.5 rounded-[9px]" alt="" />

        <div>
          <p className="truncate text-[15px] font-semibold leading-tight">{APP_NAME}</p>
          <p className="truncate text-xs text-muted">Private session</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <WallpaperPicker />

        <ThemePresetPicker />

        <ThemeToggle />
      </div>
    </header>
  );
}
export default AuthHeader;
