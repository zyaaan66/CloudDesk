import { avatarColor, cx, initialsOf } from "@/lib/format";

interface AvatarProps {
  name: string | null | undefined;
  seed?: number | string;
  className?: string;
  color?: string;
}

export function Avatar({ name, seed, className, color }: AvatarProps) {
  return (
    <span
      className={cx("avatar", color ?? avatarColor(seed ?? name ?? "?"), className)}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}
