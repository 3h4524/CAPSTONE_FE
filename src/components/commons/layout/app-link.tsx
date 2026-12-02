// eslint-disable-next-line no-restricted-imports
import NextLink from "next/link";
import type { ComponentProps } from "react";

type AppLinkProps = Omit<ComponentProps<typeof NextLink>, "prefetch">;

export const AppLink = ({ href, as, ...props }: AppLinkProps) => {
  const canPrefetch = href === "/features" && (as === undefined || as === href);

  return <NextLink {...props} href={href} as={as} prefetch={canPrefetch ? null : false} />;
};
