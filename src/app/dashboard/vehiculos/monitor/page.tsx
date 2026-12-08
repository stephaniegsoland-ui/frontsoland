import { fetchFleetData, fetchVehicleInspectionHistory } from "@/actions/vehiculos";
import { fetchPersonalData } from "@/actions/personal";
import { getApiUrl } from "@/lib/backend-url";
import { VehicleMonitorClient } from './VehicleMonitorClient';

export default async function VehicleMonitorPage() {
  const [data, personalData, inspectionData] = await Promise.all([
    fetchFleetData(),
    fetchPersonalData(),
    fetchVehicleInspectionHistory(),
  ]);
  const vehicles = Array.isArray(data.vehicles) ? data.vehicles : [];
  const users = Array.isArray(personalData) ? personalData : [];
  const inspections = Array.isArray(inspectionData.history) ? inspectionData.history : [];
  const userById = new Map(users.map((user) => [String(user.id), user]));
  const photoByVehicleId = new Map<string, string>();

  for (const inspection of inspections) {
    const vehicleId = String(inspection.vehicle_id);
    if (photoByVehicleId.has(vehicleId)) continue;

    const photoPath = inspection.before_images?.[0]
      ?? inspection.before_image
      ?? inspection.after_images?.[0]
      ?? inspection.after_image;
    if (photoPath) photoByVehicleId.set(vehicleId, getApiUrl(photoPath));
  }

  const vehiclesWithDetails = vehicles.map((vehicle) => {
    const driver = vehicle.user_id ? userById.get(String(vehicle.user_id)) : undefined;

    return {
      ...vehicle,
      driver: driver
        ? {
            name: driver.nombre_completo || driver.username || driver.email,
            email: driver.email,
            role: driver.cargo,
          }
        : null,
      photoUrl: photoByVehicleId.get(String(vehicle.id)) ?? null,
    };
  });

  return (
    <VehicleMonitorClient
      vehicles={vehiclesWithDetails}
      error={"error" in data ? data.error : undefined}
      driverError={"error" in personalData ? personalData.error : undefined}
      photoError={"error" in inspectionData ? inspectionData.error : undefined}
    />
  );
}
