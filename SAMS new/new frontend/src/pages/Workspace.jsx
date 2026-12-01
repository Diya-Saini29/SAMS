import { useAuth } from "../context/AuthContext";
import Dashboard from "./Dashboard";
import FlightOpsDashboard from "./dashboards/FlightOpsDashboard";
import BaggageDashboard from "./dashboards/BaggageDashboard";
import TransportDashboard from "./dashboards/TransportDashboard";
import PassengerDashboard from "./dashboards/PassengerDashboard";
import MaintenanceDashboard from "./dashboards/MaintenanceDashboard";
import PassengerServicesDashboard from "./dashboards/PassengerServicesDashboard";

// One login, then the workspace for the user's role + department (SRS FR-1.5, FR-9.1)
const DEPARTMENT_WORKSPACES = {
  FLIGHT_OPS: FlightOpsDashboard,
  BAGGAGE: BaggageDashboard,
  GROUND_TRANSPORT: TransportDashboard,
  MAINTENANCE: MaintenanceDashboard,
  PASSENGER_SERVICES: PassengerServicesDashboard,
};

export default function Workspace() {
  const { user } = useAuth();

  if (user?.role === "passenger") return <PassengerDashboard />;

  const DeptWorkspace = DEPARTMENT_WORKSPACES[user?.department];
  if (DeptWorkspace) return <DeptWorkspace />;

  // Central / Super Admin (and departments without a workspace yet) see the airport overview
  return <Dashboard />;
}