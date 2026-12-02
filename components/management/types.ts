import type { Store } from "../../lib/data";

type Page = "incidents" | "cameras" | "settings" | "notifications";
export type ManagementProps = {
  page: Page;
  store: Store;
  update: (fn: (previous: Store) => Store) => void;
  toast: (msg: string) => void;
  selected: string | null;
  select: (id: string | null) => void;
  accessKey: string;
  setAccessKey: (value: string) => void;
  onCamera: (id: string) => void;
};
