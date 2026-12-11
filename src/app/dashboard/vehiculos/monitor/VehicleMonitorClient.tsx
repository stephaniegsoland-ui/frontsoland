"use client";

import { useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import {
  Box,
  Grid,
  Text,
  Flex,
  HStack,
  VStack,
  Button,
  Badge,
  Image as ChakraImage,
} from "@chakra-ui/react";
import { AlertTriangle, Fuel, Gauge, MapPin, Navigation, Pause, Play, Radio, RotateCcw, Thermometer, Truck } from "lucide-react";
import { completeVehicleServiceAction } from "@/actions/vehiculos";

interface Vehicle {
  id: string;
  license_plate: string;
  model: string;
  status: string;
  km_actual: number;
  service_interval_km?: number | null;
  last_service_km?: number | null;
  driver?: Driver | null;
  photoUrl?: string | null;
}

interface Driver {
  name: string;
  email?: string;
  role?: string;
}

interface MapVehicle {
  id: string;
  plate: string;
  model: string;
  status: string;
  km: number;
  driver: Driver | null;
  photoUrl: string | null;
  photoIsReference: boolean;
  route: readonly { lat: number; lng: number }[];
  isDemo: boolean;
  telemetry: VehicleTelemetry | null;
  serviceIntervalKm: number | null;
  lastServiceKm: number | null;
}

interface VehicleTelemetry {
  id: string;
  vehicle_id: string;
  recorded_at: string;
  latitude: number | null;
  longitude: number | null;
  fuel_percent: number | null;
  engine_temperature_c: number | null;
  speed_kmh: number | null;
  odometer_km: number | null;
  ignition_on: boolean;
}

interface VehicleMonitorClientProps {
  vehicles: Vehicle[];
  error?: string;
  driverError?: string;
  photoError?: string;
  telemetry: VehicleTelemetry[];
  telemetryError?: string;
  canManageMaintenance: boolean;
}

const DEMO_HILUX_IMAGE = "/toyota-hilux-2025-australia.png";

const DEMO_VEHICLES = [
  {
    id: "demo-01",
    plate: "DEMO-01",
    model: "Toyota Hilux 2025",
    route: [
      { lat: 9.754, lng: -63.192 },
      { lat: 9.747, lng: -63.184 },
      { lat: 9.739, lng: -63.177 },
      { lat: 9.746, lng: -63.169 },
    ],
  },
  {
    id: "demo-02",
    plate: "DEMO-02",
    model: "Toyota Hilux 2025",
    route: [
      { lat: 9.735, lng: -63.205 },
      { lat: 9.742, lng: -63.197 },
      { lat: 9.751, lng: -63.19 },
      { lat: 9.758, lng: -63.181 },
    ],
  },
  {
    id: "demo-03",
    plate: "DEMO-03",
    model: "Toyota Hilux 2025",
    route: [
      { lat: 9.73, lng: -63.186 },
      { lat: 9.738, lng: -63.194 },
      { lat: 9.748, lng: -63.179 },
      { lat: 9.755, lng: -63.17 },
    ],
  },
] as const;

const DEMO_MAP_CENTER = { lat: 9.745, lng: -63.187 };
const DEMO_MAP_ZOOM = 12;

function projectToDemoMap(
  position: { lat: number; lng: number },
  width: number,
  height: number,
  center: { lat: number; lng: number } = DEMO_MAP_CENTER,
) {
  const worldSize = 256 * 2 ** DEMO_MAP_ZOOM;
  const toWorldY = (latitude: number) => {
    const sinLatitude = Math.sin((latitude * Math.PI) / 180);
    return (0.5 - Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI)) * worldSize;
  };
  const x = ((position.lng + 180) / 360) * worldSize;
  const centerX = ((center.lng + 180) / 360) * worldSize;
  const y = toWorldY(position.lat);
  const centerY = toWorldY(center.lat);

  return {
    left: 50 + ((x - centerX) / width) * 100,
    top: 50 + ((y - centerY) / height) * 100,
  };
}

export function VehicleMonitorClient({
  vehicles,
  error,
  driverError,
  photoError,
  telemetry,
  telemetryError,
  canManageMaintenance,
}: VehicleMonitorClientProps) {
  const [simulationRunning, setSimulationRunning] = useState(false);
  const [simulationStep, setSimulationStep] = useState(0);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(vehicles[0]?.id ?? DEMO_VEHICLES[0].id);
  const [mapSize, setMapSize] = useState({ width: 800, height: 380 });
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const activeCount = vehicles.filter((vehicle) =>
    vehicle.status?.toLowerCase() === "activo"
  ).length;
  const telemetryByVehicle = new Map(
    telemetry.map((item) => [String(item.vehicle_id), item]),
  );
  const synchronizedCount = telemetry.filter((item) =>
    item.latitude !== null && item.longitude !== null
  ).length;
  const mapVehicles: MapVehicle[] = vehicles.length > 0
    ? vehicles.map((vehicle, index) => {
        const vehicleTelemetry = telemetryByVehicle.get(String(vehicle.id)) ?? null;
        const liveRoute = vehicleTelemetry?.latitude != null && vehicleTelemetry.longitude != null
          ? [{ lat: vehicleTelemetry.latitude, lng: vehicleTelemetry.longitude }]
          : DEMO_VEHICLES[index % DEMO_VEHICLES.length].route;
        return {
          id: vehicle.id,
          plate: vehicle.license_plate,
          model: vehicle.model,
          status: vehicle.status,
          km: vehicleTelemetry?.odometer_km ?? vehicle.km_actual,
          driver: vehicle.driver ?? null,
          photoUrl: vehicle.photoUrl ?? (/hilux/i.test(vehicle.model) ? DEMO_HILUX_IMAGE : null),
          photoIsReference: !vehicle.photoUrl && /hilux/i.test(vehicle.model),
          route: liveRoute,
          isDemo: vehicleTelemetry?.latitude == null || vehicleTelemetry.longitude == null,
          telemetry: vehicleTelemetry,
          serviceIntervalKm: vehicle.service_interval_km ?? null,
          lastServiceKm: vehicle.last_service_km ?? null,
        };
      })
    : DEMO_VEHICLES.map((vehicle) => ({
        id: vehicle.id,
        plate: vehicle.plate,
        model: vehicle.model,
        status: "Simulación",
        km: 0,
        driver: { name: "Chofer de demostración" },
        photoUrl: DEMO_HILUX_IMAGE,
        photoIsReference: true,
        route: vehicle.route,
        isDemo: true,
        telemetry: null,
        serviceIntervalKm: null,
        lastServiceKm: null,
      }));
  const selectedVehicle = mapVehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? mapVehicles[0];
  const selectedVehicleIndex = mapVehicles.indexOf(selectedVehicle);
  const currentPosition = selectedVehicle.route[
    (simulationStep + selectedVehicleIndex) % selectedVehicle.route.length
  ];
  const livePosition = selectedVehicle.telemetry?.latitude != null && selectedVehicle.telemetry.longitude != null
    ? { lat: selectedVehicle.telemetry.latitude, lng: selectedVehicle.telemetry.longitude }
    : null;
  const mapCenter = livePosition ?? DEMO_MAP_CENTER;
  const nextServiceKm = selectedVehicle.serviceIntervalKm != null && selectedVehicle.lastServiceKm != null
    ? selectedVehicle.serviceIntervalKm + selectedVehicle.lastServiceKm
    : null;
  const serviceRemainingKm = nextServiceKm == null ? null : nextServiceKm - selectedVehicle.km;
  const selectedRoutePoints = mapSize.width > 0
    ? selectedVehicle.route.map((point) => projectToDemoMap(point, mapSize.width, mapSize.height, mapCenter))
    : [];
  const selectedRoutePath = selectedRoutePoints
    .map((point) => `${(point.left / 100) * mapSize.width},${(point.top / 100) * mapSize.height}`)
    .join(" ");

  useEffect(() => {
    const mapContainer = mapContainerRef.current;
    if (!mapContainer) return;

    const observer = new ResizeObserver(([entry]) => {
      setMapSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });

    observer.observe(mapContainer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!simulationRunning) return;

    const intervalId = window.setInterval(() => {
      setSimulationStep((step) => step + 1);
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [simulationRunning]);

  return (
    <Box p={{ base: 4, md: 6 }} bg="var(--soland-surface-08080a)" minH="100vh" color="var(--soland-text-primary)">
      <Flex justify="space-between" align={{ base: "start", md: "center" }} gap={4} mb={6} direction={{ base: "column", md: "row" }}>
        <HStack align="start" gap={3}>
          <MapPin color="var(--soland-accent-text)" size={28} />
          <Box>
            <Text fontSize="2xl" fontWeight="bold" color="var(--soland-accent-text)">
              Supervisión geográfica de vehículos
            </Text>
            <Text color="gray.400">Flota de la empresa y mapa de Google Maps.</Text>
          </Box>
        </HStack>
        <Button asChild size="sm" variant="outline">
          <NextLink href="/dashboard/vehiculos">Ver gestión de flota</NextLink>
        </Button>
      </Flex>

      {error && (
        <Box role="alert" mb={5} p={4} borderRadius="lg" bg="red.950" border="1px solid" borderColor="red.800">
          <HStack align="start">
            <AlertTriangle size={18} />
            <Text color="red.200">{error}</Text>
          </HStack>
        </Box>
      )}
      {(driverError || photoError) && (
        <Box role="status" mb={5} p={4} borderRadius="lg" bg="yellow.950" border="1px solid" borderColor="yellow.800">
          <Text color="yellow.200" fontSize="sm">
            {driverError && `No se pudieron cargar los datos de los choferes: ${driverError}`}
            {driverError && photoError && " "}
            {photoError && `No se pudieron cargar las fotos de inspección: ${photoError}`}
          </Text>
        </Box>
      )}

      {telemetryError && (
        <Box role="alert" mb={5} p={4} borderRadius="lg" bg="red.950" border="1px solid" borderColor="red.800">
          <Text color="red.200">{telemetryError}</Text>
        </Box>
      )}

      <Grid templateColumns={{ base: "1fr", md: "repeat(3, 1fr)" }} gap={4} mb={6}>
        {[
          { label: "Vehículos registrados", value: vehicles.length, icon: Truck },
          { label: "Unidades operativas", value: activeCount, icon: Navigation },
          { label: "Coordenadas GPS sincronizadas", value: synchronizedCount, icon: Radio },
        ].map(({ label, value, icon: Icon }) => (
          <HStack key={label} bg="var(--soland-surface-18181b)" p={4} borderRadius="lg" gap={3}>
            <Icon color="var(--soland-accent-text)" />
            <VStack align="start" gap={0}>
              <Text fontSize="xs" color="gray.400">{label}</Text>
              <Text fontSize="2xl" fontWeight="bold">{value}</Text>
            </VStack>
          </HStack>
        ))}
      </Grid>

      <Grid templateColumns={{ base: "1fr", xl: "1.4fr 1fr" }} gap={6}>
        <Box bg="var(--soland-surface-18181b)" borderRadius="xl" overflow="hidden">
          <Flex justify="space-between" align="center" p={4} borderBottom="1px solid" borderColor="whiteAlpha.100">
            <Box>
              <Text fontWeight="bold">Google Maps · simulación</Text>
              <Text fontSize="xs" color="gray.400">{selectedVehicle.plate} · {selectedVehicle.model}</Text>
            </Box>
            <HStack>
              <Badge colorPalette={selectedVehicle.telemetry ? "green" : "purple"} variant="subtle">
                {selectedVehicle.telemetry ? "EN TIEMPO REAL" : "DEMO"}
              </Badge>
              <Button
                size="sm"
                colorPalette={simulationRunning ? "gray" : "yellow"}
                variant={simulationRunning ? "outline" : "solid"}
                onClick={() => setSimulationRunning((running) => !running)}
              >
                {simulationRunning ? <Pause size={15} /> : <Play size={15} />}
                {simulationRunning ? "Pausar" : "Iniciar"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                aria-label="Reiniciar simulación"
                onClick={() => {
                  setSimulationRunning(false);
                  setSimulationStep(0);
                }}
              >
                <RotateCcw size={15} />
              </Button>
            </HStack>
          </Flex>
          <Box ref={mapContainerRef} position="relative" h={{ base: "280px", md: "380px" }}>
            <iframe
              title="Mapa de simulación de vehículos en Google Maps"
              src={`https://maps.google.com/maps?ll=${mapCenter.lat},${mapCenter.lng}&z=${DEMO_MAP_ZOOM}&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              style={{ position: "absolute", inset: 0, zIndex: 0, border: 0, width: "100%", height: "100%", pointerEvents: "none" }}
            />
            <svg
              aria-hidden="true"
              viewBox={`0 0 ${mapSize.width} ${mapSize.height}`}
              preserveAspectRatio="none"
              style={{ position: "absolute", inset: 0, zIndex: 1, width: "100%", height: "100%", pointerEvents: "none" }}
            >
              <polyline
                points={selectedRoutePath}
                fill="none"
                stroke="#f6ad55"
                strokeWidth="4"
                strokeDasharray="9 7"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
            {mapVehicles.map((mapVehicle, index) => {
              const position = mapVehicle.route[
                (simulationStep + index) % mapVehicle.route.length
              ];
              const markerPosition = projectToDemoMap(position, mapSize.width, mapSize.height, mapCenter);
              const isSelected = selectedVehicleId === mapVehicle.id;
              const markerImageUrl = mapVehicle.isDemo || /hilux/i.test(mapVehicle.model)
                ? DEMO_HILUX_IMAGE
                : null;

              return (
                <button
                  key={mapVehicle.id}
                  type="button"
                  aria-label={`Seleccionar ${mapVehicle.plate} en el mapa`}
                  title={`${mapVehicle.plate} · ${mapVehicle.model}`}
                  onClick={() => setSelectedVehicleId(mapVehicle.id)}
                  style={{
                    position: "absolute",
                    left: `${markerPosition.left}%`,
                    top: `${markerPosition.top}%`,
                    transform: "translate(-50%, -50%)",
                    zIndex: 2,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 58,
                    height: 40,
                    padding: 0,
                    border: 0,
                    background: "transparent",
                    color: isSelected ? "#f6ad55" : "#a78bfa",
                    filter: `drop-shadow(0 2px 4px rgba(0,0,0,0.85))${isSelected ? " drop-shadow(0 0 4px #f6ad55)" : ""}`,
                    cursor: "pointer",
                  }}
                >
                  {markerImageUrl ? (
                    <ChakraImage
                      src={markerImageUrl}
                      alt="Figura recortada de Toyota Hilux 2025"
                      width="58px"
                      height="40px"
                      objectFit="contain"
                    />
                  ) : <Truck size={30} color={isSelected ? "#f6ad55" : "#a78bfa"} />}
                </button>
              );
            })}
            <Box position="absolute" zIndex={3} bottom={3} left={3} right={3} px={3} py={2} borderRadius="md" bg="blackAlpha.800">
              <Text color="white" fontSize="sm">
                Los marcadores son simulados en Maturín, Venezuela; no representan vehículos reales ni datos de Mundo GPS.
              </Text>
            </Box>
          </Box>
          <Flex justify="space-between" align="center" gap={3} px={4} py={3} borderTop="1px solid" borderColor="whiteAlpha.100">
            <Text color="gray.400" fontSize="xs">Lat: {currentPosition.lat.toFixed(4)} · Lng: {currentPosition.lng.toFixed(4)}</Text>
            <Badge colorPalette={simulationRunning ? "green" : "gray"} variant="subtle">
              {simulationRunning ? "En movimiento" : "En pausa"}
            </Badge>
          </Flex>
        </Box>

        <Box bg="var(--soland-surface-18181b)" borderRadius="xl" p={4}>
          <Text fontWeight="bold" mb={3}>Vehículos simulados</Text>
          <VStack align="stretch" gap={2} mb={5}>
            {mapVehicles.map((mapVehicle) => (
              <Button
                key={mapVehicle.id}
                variant={selectedVehicleId === mapVehicle.id ? "solid" : "outline"}
                colorPalette={selectedVehicleId === mapVehicle.id ? "yellow" : "gray"}
                justifyContent="space-between"
                onClick={() => setSelectedVehicleId(mapVehicle.id)}
              >
                <HStack>
                  {mapVehicle.photoUrl ? (
                    <ChakraImage
                      src={mapVehicle.photoUrl}
                      alt={mapVehicle.photoIsReference ? "Foto de referencia Toyota Hilux 2025" : `Foto real de ${mapVehicle.plate}`}
                      width="36px"
                      height="28px"
                      objectFit="cover"
                      borderRadius="sm"
                    />
                  ) : <Truck size={16} />}
                  <Text>{mapVehicle.plate} · {mapVehicle.model}</Text>
                </HStack>
                <Badge colorPalette={mapVehicle.isDemo ? "purple" : "yellow"} variant="subtle">
                  {mapVehicle.isDemo ? "Demo" : "Simulado"}
                </Badge>
              </Button>
            ))}
          </VStack>
          <Box mb={5} p={3} borderRadius="lg" bg="var(--soland-surface-0b0b0c)">
            <Text fontWeight="bold" mb={3}>Detalle del vehículo seleccionado</Text>
            <HStack align="start" gap={3}>
              {selectedVehicle.photoUrl ? (
                <ChakraImage
                  src={selectedVehicle.photoUrl}
                  alt={selectedVehicle.photoIsReference ? "Foto de referencia Toyota Hilux 2025" : `Foto real de ${selectedVehicle.plate}`}
                  width="104px"
                  height="76px"
                  objectFit="cover"
                  borderRadius="md"
                />
              ) : (
                <Flex width="104px" height="76px" align="center" justify="center" borderRadius="md" bg="whiteAlpha.100">
                  <VStack gap={1}>
                    <Truck size={22} />
                    <Text fontSize="2xs" color="gray.400">Sin foto real</Text>
                  </VStack>
                </Flex>
              )}
              <Box>
                <Text fontWeight="semibold">{selectedVehicle.plate}</Text>
                <Text fontSize="sm" color="gray.400">{selectedVehicle.model}</Text>
                <Text fontSize="xs" color="gray.500">{selectedVehicle.km.toLocaleString("es-ES")} km · {selectedVehicle.status}</Text>
              </Box>
            </HStack>
            {selectedVehicle.photoIsReference && (
              <Text mt={2} fontSize="xs" color="gray.500">
                Foto de referencia Toyota Hilux 2025, no una foto de la unidad asignada.
              </Text>
            )}
            {selectedVehicle.telemetry && (
              <Grid templateColumns="repeat(3, 1fr)" gap={2} mt={3}>
                <Box p={2} borderRadius="md" bg="var(--soland-surface-18181b)">
                  <HStack gap={1}>
                    <Fuel size={14} color={selectedVehicle.telemetry.fuel_percent != null && selectedVehicle.telemetry.fuel_percent <= 15 ? "#f87171" : "#a3e635"} />
                    <Text fontSize="2xs" color="gray.400">Combustible</Text>
                  </HStack>
                  <Text fontWeight="bold">
                    {selectedVehicle.telemetry.fuel_percent != null ? `${selectedVehicle.telemetry.fuel_percent.toFixed(1)}%` : "N/D"}
                  </Text>
                </Box>
                <Box p={2} borderRadius="md" bg="var(--soland-surface-18181b)">
                  <HStack gap={1}>
                    <Thermometer size={14} color={selectedVehicle.telemetry.engine_temperature_c != null && selectedVehicle.telemetry.engine_temperature_c >= 105 ? "#f87171" : "#facc15"} />
                    <Text fontSize="2xs" color="gray.400">Temperatura</Text>
                  </HStack>
                  <Text fontWeight="bold">
                    {selectedVehicle.telemetry.engine_temperature_c != null ? `${selectedVehicle.telemetry.engine_temperature_c.toFixed(1)} °C` : "N/D"}
                  </Text>
                </Box>
                <Box p={2} borderRadius="md" bg="var(--soland-surface-18181b)">
                  <HStack gap={1}>
                    <Gauge size={14} color="#60a5fa" />
                    <Text fontSize="2xs" color="gray.400">Velocidad</Text>
                  </HStack>
                  <Text fontWeight="bold">
                    {selectedVehicle.telemetry.speed_kmh != null ? `${selectedVehicle.telemetry.speed_kmh.toFixed(1)} km/h` : "N/D"}
                  </Text>
                </Box>
              </Grid>
            )}
            <Box mt={3}>
              <Text fontSize="xs" color="gray.400">Chofer asignado</Text>
              <Text fontWeight="medium">{selectedVehicle.driver?.name ?? "Sin chofer asignado"}</Text>
              {selectedVehicle.driver?.role && <Text fontSize="sm" color="gray.400">{selectedVehicle.driver.role}</Text>}
              {selectedVehicle.driver?.email && <Text fontSize="sm" color="gray.400">{selectedVehicle.driver.email}</Text>}
            </Box>
            {selectedVehicle.serviceIntervalKm != null && (
              <Box mt={3} p={3} borderRadius="md" bg="var(--soland-surface-18181b)">
                <Text fontSize="xs" color="gray.400">Mantenimiento preventivo</Text>
                {nextServiceKm == null ? (
                  <Text fontSize="sm" color="orange.300">Registra el kilometraje del último servicio para calcular el próximo.</Text>
                ) : (
                  <Text fontSize="sm" color={serviceRemainingKm! <= 0 ? "red.300" : serviceRemainingKm! <= 500 ? "orange.300" : "green.300"}>
                    Próximo servicio: {nextServiceKm.toLocaleString("es-ES")} km
                    {serviceRemainingKm! <= 0
                      ? ` · vencido hace ${Math.abs(serviceRemainingKm!).toLocaleString("es-ES")} km`
                      : ` · faltan ${serviceRemainingKm!.toLocaleString("es-ES")} km`}
                  </Text>
                )}
                {canManageMaintenance && nextServiceKm != null && serviceRemainingKm! <= 0 && (
                  <Button
                    mt={2}
                    size="xs"
                    colorPalette="yellow"
                    onClick={async () => {
                      const result = await completeVehicleServiceAction(selectedVehicle.id);
                      if (result.error) {
                        window.alert(result.error);
                      } else {
                        window.location.reload();
                      }
                    }}
                  >
                    Registrar servicio realizado
                  </Button>
                )}
              </Box>
            )}
            <Box mt={3}>
              <Text fontSize="xs" color="gray.400" mb={2}>Ruta simulada · puntos del recorrido</Text>
              <VStack align="stretch" gap={1}>
                {selectedVehicle.route.map((point, index) => (
                  <HStack key={`${point.lat}-${point.lng}`} gap={2}>
                    <Badge colorPalette={index === 0 ? "green" : index === selectedVehicle.route.length - 1 ? "red" : "gray"} variant="subtle">
                      {index + 1}
                    </Badge>
                    <Text fontSize="xs" color="gray.300">
                      {point.lat.toFixed(4)}, {point.lng.toFixed(4)}
                    </Text>
                  </HStack>
                ))}
              </VStack>
            </Box>
          </Box>
          <Text fontWeight="bold" mb={4}>Unidades de la flota</Text>
          {vehicles.length === 0 && !error ? (
            <Text color="gray.400" py={6} textAlign="center">No hay vehículos registrados.</Text>
          ) : (
            <VStack align="stretch" gap={3}>
              {vehicles.map((vehicle) => (
                <Flex key={vehicle.id} justify="space-between" align="center" gap={3} p={3} borderRadius="lg" bg="var(--soland-surface-0b0b0c)">
                  <HStack minW={0} gap={3}>
                    <Truck size={18} color="var(--soland-accent-text)" />
                    <Box minW={0}>
                      <Text fontWeight="semibold" truncate>{vehicle.license_plate}</Text>
                      <Text fontSize="xs" color="gray.400" truncate>{vehicle.model} · {vehicle.km_actual.toLocaleString("es-ES")} km</Text>
                    </Box>
                  </HStack>
                  <VStack align="end" gap={1} flexShrink={0}>
                    <Badge colorPalette={vehicle.status?.toLowerCase() === "activo" ? "green" : "gray"} variant="subtle">
                      {vehicle.status || "Sin estado"}
                    </Badge>
                    <Text fontSize="xs" color="gray.500">
                      {telemetryByVehicle.has(String(vehicle.id)) ? "Telemetría sincronizada" : "Sin telemetría"}
                    </Text>
                  </VStack>
                </Flex>
              ))}
            </VStack>
          )}
        </Box>
      </Grid>
    </Box>
  );
}
