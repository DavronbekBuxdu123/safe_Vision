"use client";

import IncidentList from "./management/Incidents";
import Cameras from "./management/Cameras";
import Notices from "./management/Notifications";
import Preferences from "./management/Settings";
import type { ManagementProps as Props } from "./management/types";
import "./manage.css";

export default function Management(props: Props) {
  switch (props.page) {
    case "incidents":
      return <IncidentList key={props.store.settings.mode} {...props} />;
    case "cameras":
      return <Cameras key={props.store.settings.mode} {...props} />;
    case "notifications":
      return <Notices key={props.store.settings.mode} {...props} />;
    case "settings":
      return (
        <Preferences key={JSON.stringify(props.store.settings)} {...props} />
      );
  }
}
