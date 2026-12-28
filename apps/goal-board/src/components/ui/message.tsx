import type { ComponentProps } from "react";
import { cn } from "../../ui-utils";

export function Message({ align = "start", className, ...props }: ComponentProps<"div"> & { align?: "start" | "end" }) {
    return <div data-slot="message" data-align={align}
        className={cn("group/message relative flex w-full min-w-0 items-start gap-3", className)} {...props} />;
}

export function MessageContent({ className, ...props }: ComponentProps<"div">) {
    return <div data-slot="message-content"
        className={cn("flex min-w-0 flex-1 flex-col gap-3 group-data-[align=end]/message:items-end", className)} {...props} />;
}

export function Bubble({ className, ...props }: ComponentProps<"div">) {
    return <div data-slot="bubble" className={cn("min-w-0 max-w-[84%] self-end", className)} {...props} />;
}

export function BubbleContent({ className, ...props }: ComponentProps<"p">) {
    return <p data-slot="bubble-content"
        className={cn("rounded-[18px] rounded-br-[5px] bg-secondary px-4 py-3 leading-relaxed whitespace-pre-wrap wrap-anywhere", className)} {...props} />;
}

export function Marker({ className, ...props }: ComponentProps<"div">) {
    return <div data-slot="marker" className={cn("flex min-w-0 items-start gap-2 text-xs text-muted-foreground", className)} {...props} />;
}

export function MarkerContent({ className, ...props }: ComponentProps<"p">) {
    return <p data-slot="marker-content" className={cn("min-w-0 whitespace-pre-wrap wrap-anywhere", className)} {...props} />;
}
