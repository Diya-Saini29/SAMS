import { useEffect, useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  ChevronRight,
  Search,
  X,
  Edit3,
  Trash2,
  RefreshCw,
  Plus,
} from "lucide-react";
import { flightsApi, luggageApi } from "../lib/api";
import { useAuth } from "../context/AuthContext";

// Must match the enum in backend/src/models/Luggage.js
const LUGGAGE_STATUSES = ["checked-in", "in-transit", "arrived", "claimed", "lost"];

// Bags not yet delivered to the passenger
const isPending = (s) => s === "checked-in" || s === "in-transit";

const statusBadge = (status) => {
  const value = String(status || "").toLowerCase();

  let cls = "status-green";
  if (value === "lost" || value.includes("missing")) cls = "status-red";
  else if (value.includes("pending")) cls = "status-orange";
  else if (value === "in-transit" || value === "checked-in") cls = "status-blue";
  else if (value === "no luggage") cls = "status-gray";

  return <span className={`status ${cls}`}>{status || "—"}</span>;
};

const getFlightId = (flight) => flight?._id || flight?.id || null;

const getFlightNumber = (flight) => flight?.flightNumber || "—";

const getFlightDate = (flight) => {
  const value = flight?.departureTime;
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

// Luggage.flight is populated by the backend ({_id, flightNumber, ...}),
// but handle a plain id string too.
const luggageFlightId = (item) =>
  typeof item?.flight === "object" ? getFlightId(item.flight) : item?.flight;

const emptyForm = {
  passengerName: "",
  flight: "",
  luggageTag: "",
  weight: "",
  status: "checked-in",
  location: "",
};

export default function Luggage() {
  // Buttons follow the permission table (backend enforces it too)
  const { can } = useAuth();
  const canCreate = can("luggage", "create");
  const canUpdate = can("luggage", "update");
  const canDelete = can("luggage", "delete");

  const [flights, setFlights] = useState([]);
  const [luggage, setLuggage] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [selectedFlightId, setSelectedFlightId] = useState(null);
  const [detailSearch, setDetailSearch] = useState("");

  // null = closed, {} = add, {_id,...} = edit
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [flightResponse, luggageResponse] = await Promise.all([
        flightsApi.list(),
        luggageApi.list(),
      ]);
      // API shape: { success, count, data: [...] }
      setFlights(flightResponse.data?.data || []);
      setLuggage(luggageResponse.data?.data || []);
    } catch (err) {
      console.error("Failed to load luggage data:", err);
      setError(
        err.response?.data?.message ||
          "Could not load luggage. Check that the backend is running and that this role has access."
      );
      setFlights([]);
      setLuggage([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // One summary row per flight (unfiltered)
  const allRows = useMemo(() => {
    return flights.map((flight) => {
      const flightId = getFlightId(flight);
      const relatedLuggage = luggage.filter(
        (item) => String(luggageFlightId(item)) === String(flightId)
      );

      const total = relatedLuggage.length;
      const pending = relatedLuggage.filter((i) => isPending(i.status)).length;
      const missing = relatedLuggage.filter((i) => i.status === "lost").length;
      // Flight Ops gets bags without passenger names (summary only) — show "—" then
      const namesHidden = total > 0 && relatedLuggage.every((i) => i.passengerName === undefined);
      const passengers = namesHidden
        ? "—"
        : new Set(relatedLuggage.map((i) => (i.passengerName || "").trim().toLowerCase()).filter(Boolean)).size;

      let status = "All Delivered";
      if (total === 0) status = "No Luggage";
      else if (missing > 0) status = `${missing} Missing`;
      else if (pending > 0) status = `${pending} Pending`;

      return {
        flight,
        flightId,
        flightNumber: getFlightNumber(flight),
        date: getFlightDate(flight),
        origin: flight?.origin || "—",
        destination: flight?.destination || "—",
        passengers,
        total,
        pending,
        missing,
        status,
        relatedLuggage,
      };
    });
  }, [flights, luggage]);

  const flightRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter((row) =>
      [row.flightNumber, row.flight?.airline, row.origin, row.destination, row.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [allRows, search]);

  // Derived from fresh data, so it updates after add/edit/delete
  const selectedFlight = allRows.find((r) => String(r.flightId) === String(selectedFlightId)) || null;

  const detailItems = useMemo(() => {
    if (!selectedFlight) return [];
    const q = detailSearch.trim().toLowerCase();
    if (!q) return selectedFlight.relatedLuggage;
    return selectedFlight.relatedLuggage.filter((i) =>
      [i.passengerName, i.luggageTag, i.status, i.location]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [selectedFlight, detailSearch]);

  const openDetails = (row) => {
    setDetailSearch("");
    setSelectedFlightId(row.flightId);
  };

  const openAddModal = (flightId = "") => {
    setForm({ ...emptyForm, flight: flightId });
    setEditing({});
  };

  const openEditModal = (item) => {
    setForm({
      passengerName: item.passengerName || "",
      flight: luggageFlightId(item) || "",
      luggageTag: item.luggageTag || "",
      weight: item.weight ?? "",
      status: item.status || "checked-in",
      location: item.location || "",
    });
    setEditing(item);
  };

  const closeModal = () => {
    if (saving) return;
    setEditing(null);
    setForm(emptyForm);
  };

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const handleSave = async (event) => {
    event.preventDefault();

    if (!form.passengerName.trim()) return alert("Please enter passenger name.");
    if (!form.flight) return alert("Please select a flight.");
    if (!form.luggageTag.trim()) return alert("Please enter luggage tag.");
    if (form.weight === "" || Number(form.weight) < 0) return alert("Please enter a valid weight.");

    const payload = {
      passengerName: form.passengerName.trim(),
      flight: form.flight,
      luggageTag: form.luggageTag.trim(),
      weight: Number(form.weight),
      status: form.status,
      location: form.location.trim() || null,
    };

    try {
      setSaving(true);
      if (editing?._id) await luggageApi.update(editing._id, payload);
      else await luggageApi.create(payload);
      setEditing(null);
      setForm(emptyForm);
      await loadData();
    } catch (err) {
      console.error("Failed to save luggage:", err);
      alert(err?.response?.data?.message || err?.response?.data?.error || "Failed to save luggage.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete luggage ${item.luggageTag}?`)) return;
    try {
      await luggageApi.remove(item._id);
      await loadData();
    } catch (err) {
      alert(err?.response?.data?.message || "Delete failed.");
    }
  };

  return (
    <>
      <div className="resource-page fade-in">
        <div className="resource-heading">
          <div className="resource-title">
            <div className="resource-icon">
              <BriefcaseBusiness size={28} />
            </div>
            <div>
              <h1>Luggage</h1>
            </div>
          </div>

          <div className="resource-actions">
            <button type="button" className="icon-button" onClick={loadData} title="Refresh">
              <RefreshCw size={19} />
            </button>
            {canCreate && (
              <button type="button" className="primary-button" onClick={() => openAddModal()}>
                <Plus size={19} />
                Add Luggage
              </button>
            )}
          </div>
        </div>

        <div className="toolbar card">
          <div className="search-wrap">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search flights..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && <div className="error-box">{error}</div>}

        <div className="table-card card">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Flight</th>
                  <th>Airline</th>
                  <th>Date</th>
                  <th>Origin</th>
                  <th>Destination</th>
                  <th>Passengers</th>
                  <th>Total Luggage</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" className="empty">Loading flights…</td>
                  </tr>
                ) : flightRows.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="empty">No flights found.</td>
                  </tr>
                ) : (
                  flightRows.map((row) => (
                    <tr key={row.flightId} className="clickable-row" onClick={() => openDetails(row)}>
                      <td><strong>{row.flightNumber}</strong></td>
                      <td>{row.flight?.airline || "—"}</td>
                      <td>{row.date}</td>
                      <td>{row.origin}</td>
                      <td>{row.destination}</td>
                      <td>{row.passengers}</td>
                      <td><strong>{row.total}</strong></td>
                      <td>{statusBadge(row.status)}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetails(row);
                            }}
                            title="View luggage details"
                          >
                            <ChevronRight size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ========== FLIGHT LUGGAGE DETAILS ========== */}
      {selectedFlight && (
        <div className="modal-backdrop" onClick={() => setSelectedFlightId(null)}>
          <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3>Luggage Details — {selectedFlight.flightNumber}</h3>
                <p className="modal-sub">
                  {selectedFlight.flight?.airline || "—"} | {selectedFlight.origin} →{" "}
                  {selectedFlight.destination} | {selectedFlight.date}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedFlightId(null)}>
                <X />
              </button>
            </div>

            <div className="luggage-summary-grid">
              <div className="luggage-summary-card">
                <strong>{selectedFlight.passengers}</strong>
                <span>Passengers</span>
              </div>
              <div className="luggage-summary-card">
                <strong>{selectedFlight.total}</strong>
                <span>Bags</span>
              </div>
              <div className="luggage-summary-card warning">
                <strong>{selectedFlight.pending}</strong>
                <span>Pending</span>
              </div>
              <div className="luggage-summary-card danger">
                <strong>{selectedFlight.missing}</strong>
                <span>Missing</span>
              </div>
            </div>

            <div className="luggage-detail-toolbar">
              <div className="search-wrap">
                <Search size={18} />
                <input
                  type="text"
                  placeholder="Search passenger, tag, status..."
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                />
              </div>
              {canCreate && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => openAddModal(selectedFlight.flightId)}
                >
                  <Plus size={17} />
                  Add bag
                </button>
              )}
            </div>

            <div className="table-card luggage-detail-table">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Passenger Name</th>
                      <th>Luggage Tag</th>
                      <th>Weight</th>
                      <th>Status</th>
                      <th>Location</th>
                      {(canUpdate || canDelete) && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {detailItems.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="empty">
                          {selectedFlight.relatedLuggage.length === 0
                            ? "No luggage records linked to this flight yet."
                            : "No bags match your search."}
                        </td>
                      </tr>
                    ) : (
                      detailItems.map((item, index) => (
                        <tr key={item._id}>
                          <td>{index + 1}</td>
                          <td><strong>{item.passengerName || "—"}</strong></td>
                          <td>{item.luggageTag || "—"}</td>
                          <td>{item.weight != null ? `${item.weight} kg` : "—"}</td>
                          <td>{statusBadge(item.status)}</td>
                          <td>{item.location || "—"}</td>
                          {(canUpdate || canDelete) && (
                            <td>
                              <div className="row-actions">
                                {canUpdate && (
                                  <button type="button" title="Edit" onClick={() => openEditModal(item)}>
                                    <Edit3 size={16} />
                                  </button>
                                )}
                                {canDelete && (
                                  <button type="button" title="Delete" onClick={() => handleDelete(item)}>
                                    <Trash2 size={16} />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="secondary-button" onClick={() => setSelectedFlightId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========== ADD / EDIT LUGGAGE (on top of details) ========== */}
      {editing && (
        <div className="modal-backdrop modal-top" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{editing._id ? "Edit Luggage" : "Add Luggage"}</h3>
              <button type="button" onClick={closeModal} disabled={saving}>
                <X />
              </button>
            </div>

            <form onSubmit={handleSave} className="form-grid">
              <label>
                <span>Passenger Name</span>
                <input
                  type="text"
                  value={form.passengerName}
                  onChange={(e) => updateForm("passengerName", e.target.value)}
                  placeholder="Enter passenger name"
                  required
                />
              </label>

              <label>
                <span>Flight</span>
                <select value={form.flight} onChange={(e) => updateForm("flight", e.target.value)} required>
                  <option value="">Select flight...</option>
                  {flights.map((flight) => (
                    <option key={flight._id} value={flight._id}>
                      {flight.flightNumber} — {flight.airline} — {flight.origin} → {flight.destination}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Luggage Tag</span>
                <input
                  type="text"
                  value={form.luggageTag}
                  onChange={(e) => updateForm("luggageTag", e.target.value)}
                  placeholder="e.g. TAG123456"
                  required
                />
              </label>

              <label>
                <span>Weight (kg)</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.weight}
                  onChange={(e) => updateForm("weight", e.target.value)}
                  placeholder="e.g. 25"
                  required
                />
              </label>

              <label>
                <span>Status</span>
                <select value={form.status} onChange={(e) => updateForm("status", e.target.value)}>
                  {LUGGAGE_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label>
                <span>Location</span>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => updateForm("location", e.target.value)}
                  placeholder="e.g. DEL - T1"
                />
              </label>

              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={closeModal} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={saving}>
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}