"use client";

import { useEffect } from "react";

import { getApiBaseUrl } from "@/api/client";
import { Log } from "@/helpers/log";
import { signalrLogger } from "@/helpers/signalr-logger";
import { adminTestReportKeys } from "@/hooks/queries/use-admin-test-reports";
import type { HubConnection } from "@microsoft/signalr";
import { HubConnectionBuilder, HubConnectionState } from "@microsoft/signalr";
import { useQueryClient } from "@tanstack/react-query";

let sharedConnection: HubConnection | null = null;
let connectionCount = 0;

export function useTestReportEvents() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const applyChange = () => {
      queryClient.invalidateQueries({ queryKey: adminTestReportKeys.all });
    };

    connectionCount += 1;
    let isMounted = true;

    const connect = async () => {
      if (!sharedConnection) {
        sharedConnection = new HubConnectionBuilder()
          .withUrl(`${getApiBaseUrl()}/hubs/test-reports`, {
            withCredentials: true,
          })
          .withAutomaticReconnect()
          .configureLogging(signalrLogger)
          .build();

        sharedConnection.on("TestReportRunChanged", applyChange);
      }

      try {
        if (sharedConnection.state === HubConnectionState.Disconnected) {
          await sharedConnection.start();
        }
        if (isMounted) {
          applyChange();
        }
      } catch (error) {
        Log.warn({
          prefix: "test-report-events",
          message: "The live run stream did not start yet",
          data: error,
        });
        sharedConnection.onreconnected(() => {
          if (isMounted) {
            applyChange();
          }
        });
      }
    };

    void connect();

    return () => {
      isMounted = false;
      connectionCount -= 1;

      if (connectionCount === 0 && sharedConnection) {
        sharedConnection.off("TestReportRunChanged", applyChange);
        void sharedConnection.stop();
        sharedConnection = null;
      }
    };
  }, [queryClient]);
}
