import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../../ui-utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[0.5px] focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-[var(--state-disabled-opacity)] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-none hover:bg-primary-hover active:bg-state-pressed-solid",
        destructive:
          "bg-destructive text-destructive-foreground shadow-none hover:bg-destructive-hover active:bg-destructive-hover",
        outline:
          "border-[0.5px] border-input bg-background shadow-none hover:bg-accent hover:text-accent-foreground active:bg-state-pressed",
        secondary:
          "bg-secondary text-secondary-foreground shadow-none hover:bg-secondary-hover active:bg-state-pressed",
        ghost: "hover:bg-accent hover:text-accent-foreground active:bg-state-pressed",
        link: "text-primary-ink underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/**
 * 统一按钮的外观和原生交互属性；业务提交与禁用状态由调用方持有。
 * @example
 * ```tsx
 * const props: ButtonProps = { variant: "ghost", type: "button" };
 * ```
 */
export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** 将属性合并到唯一子元素，不额外创建按钮节点；调用方负责子元素的交互语义。 */
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
