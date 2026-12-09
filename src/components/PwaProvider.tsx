"use client";

import { useEffect, useState } from "react";
import { Box, Button, HStack, Text } from "@chakra-ui/react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function PwaProvider({ children }: { children: React.ReactNode }) {
  const [online, setOnline] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const updateOnlineStatus = () => setOnline(navigator.onLine);
    updateOnlineStatus();
    window.addEventListener("online", updateOnlineStatus);
    window.addEventListener("offline", updateOnlineStatus);

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("No se pudo registrar el service worker:", error);
      });
      window.addEventListener("online", () => {
        navigator.serviceWorker.ready.then((registration) => {
          const syncRegistration = registration as ServiceWorkerRegistration & {
            sync?: { register: (tag: string) => Promise<void> };
          };
          if (syncRegistration.sync) {
            syncRegistration.sync.register("soland-offline-sync").catch(() => {
              navigator.serviceWorker.controller?.postMessage("soland:sync");
            });
          } else {
            navigator.serviceWorker.controller?.postMessage("soland:sync");
          }
        });
      });
    }

    return () => {
      window.removeEventListener("online", updateOnlineStatus);
      window.removeEventListener("offline", updateOnlineStatus);
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
    };
  }, []);

  const installApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  };

  return (
    <>
      {children}
      {(!online || installPrompt) && (
        <Box
          position="fixed"
          right={{ base: 3, md: 5 }}
          bottom={{ base: 3, md: 5 }}
          zIndex={1000}
          borderWidth="1px"
          borderColor="whiteAlpha.200"
          bg="var(--soland-surface-08090a)"
          borderRadius="xl"
          boxShadow="0 12px 32px rgba(0,0,0,.35)"
          px={4}
          py={3}
        >
          <HStack gap={3}>
            {!online && (
              <Text color="orange.300" fontSize="sm">
                Sin conexión. Los cambios compatibles se guardarán localmente.
              </Text>
            )}
            {installPrompt && (
              <Button size="sm" colorPalette="yellow" onClick={installApp}>
                Instalar app
              </Button>
            )}
          </HStack>
        </Box>
      )}
    </>
  );
}
