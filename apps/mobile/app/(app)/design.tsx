/*
 * Development only: every native design primitive in the current theme,
 * inside the app shell, for comparing with the web on a simulator or
 * device. Not part of the product.
 */
import { DesignGallery } from "~/dev/DesignGallery";
import { Page } from "~/shell/AppShell";

export default function DesignScreen() {
  return (
    <Page>
      <DesignGallery />
    </Page>
  );
}
