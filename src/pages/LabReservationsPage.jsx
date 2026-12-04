import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, MenuItem, TextField, Tooltip, Typography, useTheme,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useStore } from '../store/useStore';
import { getKigaliDateTime } from '../utils/dateTime';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  laboratoryId: '',
  date: '',
  startTime: '',
  endTime: '',
  purpose: '',
};

export default function LabReservationsPage() {
  const theme = useTheme();
  const { date: today, time: currentTime } = getKigaliDateTime();
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = useStore((state) => state.currentUser);
  const canConfirm = currentUser?.role === 'admin';
  const canReserve = currentUser?.role === 'staff';
  const canViewForStudent = currentUser?.role === 'student';
  const [rows, setRows] = useState([]);
  const [laboratories, setLaboratories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [viewReservation, setViewReservation] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [reservationData, laboratoryData] = await Promise.all([
        api.get('/lab-reservations'),
        api.get('/laboratories'),
      ]);
      setRows(reservationData.items);
      setLaboratories(laboratoryData.items.filter(
        (lab) => lab.operational_status === 'Operational' && !lab.is_locked
      ));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const laboratoryId = location.state?.reserveLaboratoryId;
    if (!laboratoryId || loading) return;

    const laboratory = laboratories.find((lab) => String(lab.id) === String(laboratoryId));
    if (laboratory) {
      setForm({ ...EMPTY_FORM, laboratoryId: String(laboratory.id) });
      setFormError('');
      setOpen(true);
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [laboratories, loading, location.pathname, location.state, navigate]);

  const save = async () => {
    setFormError('');
    if (!form.laboratoryId || !form.date || !form.startTime || !form.endTime || !form.purpose.trim()) {
      setFormError('Complete all reservation fields.');
      return;
    }
    if (form.endTime <= form.startTime) {
      setFormError('End time must be after start time.');
      return;
    }

    setSaving(true);
    try {
      await api.post('/lab-reservations', form);
      setOpen(false);
      setForm(EMPTY_FORM);
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (row, status) => {
    setUpdatingId(row.id);
    setError('');
    try {
      const updated = await api.put(`/lab-reservations/${row.id}`, { status });
      setRows((currentRows) => currentRows.map((currentRow) => (
        currentRow.id === row.id ? updated : currentRow
      )));
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const columns = [
    { field: 'laboratoryName', headerName: 'Laboratory', flex: 1, minWidth: 170 },
    ...(canConfirm ? [{ field: 'reservedBy', headerName: 'Reserved By', flex: 1, minWidth: 160 }] : []),
    { field: 'date', headerName: 'Date', width: 120 },
    {
      field: 'time',
      headerName: 'Time Slot',
      width: 140,
      sortable: false,
      valueGetter: (_value, row) => `${row.startTime} – ${row.endTime}`,
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 125,
      renderCell: ({ value }) => (
        <Chip
          label={value}
          size="small"
          color={value === 'Confirmed' ? 'success' : value === 'Pending' ? 'warning' : 'default'}
          variant="outlined"
        />
      ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 130,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center">
          <Tooltip title="View reservation details">
            <IconButton
              size="small"
              aria-label={`View lab reservation ${row.id}`}
              onClick={() => setViewReservation(row)}
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {row.status !== 'Cancelled' && (
            <>
              {canConfirm && row.status === 'Pending' && (
                <Tooltip title="Confirm reservation">
                  <span>
                    <IconButton
                      size="small"
                      color="success"
                      aria-label={`Confirm lab reservation ${row.id}`}
                      disabled={updatingId !== null}
                      onClick={() => updateStatus(row, 'Confirmed')}
                    >
                      <CheckCircleOutlineIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              )}
              <Tooltip title="Cancel reservation">
                <span>
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Cancel lab reservation ${row.id}`}
                    disabled={updatingId !== null}
                    onClick={() => updateStatus(row, 'Cancelled')}
                  >
                    <CancelOutlinedIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box className="page-header">
        <Box>
          <Typography className="page-title">Lab Reservations</Typography>
          <Typography variant="body2" color="text.secondary">
            {canReserve
              ? 'Create and manage lab reservations'
              : canViewForStudent
                ? 'View and cancel your pending lab reservations'
                : 'Review and manage staff lab reservations'}
          </Typography>
        </Box>
        {canReserve && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setError('');
              setFormError('');
              setForm(EMPTY_FORM);
              setOpen(true);
            }}
          >
            Reserve a Lab
          </Button>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Box className="data-grid-shell" sx={{ bgcolor: theme.palette.background.paper, borderColor: theme.palette.divider }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading}
          slots={{ toolbar: DataGridToolbar, noRowsOverlay: EmptyGridOverlay }}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          disableRowSelectionOnClick
        />
      </Box>

      <Dialog
        open={Boolean(viewReservation)}
        onClose={() => setViewReservation(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Lab Reservation Details</DialogTitle>
        <DialogContent dividers>
          {viewReservation && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {[
                ['Laboratory', viewReservation.laboratoryName],
                ['Building', viewReservation.building],
                ['Room', viewReservation.roomNumber],
                ['Reserved By', viewReservation.reservedBy],
                ['Date', viewReservation.date],
                ['Time', `${viewReservation.startTime} – ${viewReservation.endTime}`],
                ['Purpose', viewReservation.purpose],
                ['Status', viewReservation.status],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2">{value || '—'}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewReservation(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Reserve a Lab</DialogTitle>
        <DialogContent dividers>
          {laboratories.length === 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>There are no unlocked, operational laboratories available to reserve.</Alert>
          )}
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Box className="form-grid">
            <TextField
              select
              required
              label="Laboratory"
              value={form.laboratoryId}
              onChange={(event) => setForm({ ...form, laboratoryId: event.target.value })}
              disabled={laboratories.length === 0}
            >
              {laboratories.map((lab) => (
                <MenuItem key={lab.id} value={lab.id}>
                  {lab.name} · {lab.building} / {lab.room_number}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              required
              type="date"
              label="Date"
              value={form.date}
              onChange={(event) => setForm({ ...form, date: event.target.value })}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: today }}
            />
            <TextField
              required
              type="time"
              label="Start Time"
              value={form.startTime}
              onChange={(event) => setForm({ ...form, startTime: event.target.value })}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: form.date === today ? currentTime : undefined }}
            />
            <TextField
              required
              type="time"
              label="End Time"
              value={form.endTime}
              onChange={(event) => setForm({ ...form, endTime: event.target.value })}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: form.date === today ? (form.startTime > currentTime ? form.startTime : currentTime) : form.startTime || undefined }}
            />
            <TextField
              required
              label="Purpose"
              value={form.purpose}
              onChange={(event) => setForm({ ...form, purpose: event.target.value })}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button
            variant="contained"
            onClick={save}
            disabled={saving || laboratories.length === 0}
          >
            {saving ? 'Saving…' : 'Submit Reservation'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
