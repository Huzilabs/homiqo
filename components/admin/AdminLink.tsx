import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * next/link without prefetching. In the admin every link points at a dynamic page, so prefetching
 * meant Vercel rendered each linked page (nav items, every order row) in advance — and then again
 * when it was actually opened. Admin pages load on click instead.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
