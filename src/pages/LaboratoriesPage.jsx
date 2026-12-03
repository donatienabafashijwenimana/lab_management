import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, MenuItem, TextField, Tooltip, Typography, useTheme,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import ComputerIcon from '@mui/icons-material/Computer';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useStore } from '../store/useStore';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  name: '',
  building: '',
  room_number: '',
  description: '',
  capacity: 30,
  responsible_technician: '',
  opening_time: '08:00',
  closing_time: '17:00',
  operational_status: 'Operational',
};

const STATUSES = ['Operational', 'Under Maintenance', 'Closed'];

export default function LaboratoriesPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = useStore((state) => state.currentUser);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteLab, setDeleteLab] = useState(null);
  const [viewLab, setViewLab] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lockingLabId, setLockingLabId] = useState(null);
  const canManage = currentUser?.role === 'admin';
  const canManageComputers = currentUser?.role === 'admin';
  const canReserve = currentUser?.role === 'staff';

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setRows((await api.get('/laboratories')).items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM });
    setFormError('');
    setOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setFormError('');
    try {
      if (form.id) await api.put(`/laboratories/${form.id}`, form);
      else await api.post('/laboratories', form);
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/laboratories/${deleteLab.id}`);
      setDeleteLab(null);
      await load();
    } catch (err) {
      setError(err.message);
      setDeleteLab(null);
    }
  };

  const toggleLock = async (lab) => {
    setLockingLabId(lab.id);
    setError('');
    try {
      const updatedLab = await api.put(`/laboratories/${lab.id}/lock`, { locked: !lab.is_locked });
      setRows((currentRows) => currentRows.map((row) => (
        row.id === lab.id ? { ...row, is_locked: updatedLab.is_locked } : row
      )));
    } catch (err) {
      setError(err.message);
    } finally {
      setLockingLabId(null);
    }
  };

  const columns = [
    { field: 'name', headerName: 'Laboratory', flex: 1, minWidth: 180 },
    { field: 'room_number', headerName: 'Room', width: 115 },
    { field: 'capacity', headerName: 'Capacity', width: 105 },
    {
      field: 'operational_status',
      headerName: 'Availability',
      width: 155,
      renderCell: ({ row, value }) => {
        const isLocked = Boolean(row.is_locked);
        const label = isLocked ? 'Locked' : value === 'Operational' ? 'Available' : 'Unavailable';
        return (
          <Tooltip title={isLocked ? 'Locked by administrator' : `Operational status: ${value}`}>
            <Chip
              label={label}
              size="small"
              color={isLocked ? 'error' : value === 'Operational' ? 'success' : 'warning'}
              variant="outlined"
            />
          </Tooltip>
        );
      },
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: canManage ? 300 : canReserve ? 135 : 90,
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center" gap={0.5}>
          <Tooltip title={`View details for ${row.name}`}>
            <IconButton
              size="small"
              aria-label={`View details for ${row.name}`}
              onClick={() => setViewLab(row)}
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={`View computers in ${row.name}`}>
            <IconButton
              size="small"
              aria-label={`View computers in ${row.name}`}
              onClick={() => navigate(`/computers?laboratoryId=${row.id}`)}
            >
              <ComputerIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canReserve && row.operational_status === 'Operational' && !row.is_locked && (
            <Tooltip title={`Reserve ${row.name}`}>
              <IconButton
                size="small"
                aria-label={`Reserve ${row.name}`}
                onClick={() => navigate('/lab-reservations', { state: { reserveLaboratoryId: row.id } })}
              >
                <EventAvailableIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canManageComputers && (
            <Tooltip title={`Add a computer to ${row.name}`}>
              <IconButton
                size="small"
                aria-label={`Add computer to ${row.name}`}
                onClick={() => {
                  const params = new URLSearchParams({
                    laboratoryId: String(row.id),
                    addComputer: '1',
                    returnTo: `${location.pathname}${location.search}`,
                  });
                  navigate(`/computers?${params.toString()}`);
                }}
              >
                <AddIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canManage && (
            <>
              <Tooltip title={row.is_locked ? 'Unlock laboratory' : 'Lock laboratory'}>
                <span>
                  <IconButton
                    size="small"
                    color={row.is_locked ? 'warning' : 'default'}
                    aria-label={`${row.is_locked ? 'Unlock' : 'Lock'} ${row.name}`}
                    disabled={lockingLabId !== null}
                    onClick={() => toggleLock(row)}
                  >
                    {row.is_locked ? <LockOpenIcon fontSize="small" /> : <LockIcon fontSize="small" />}
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Edit laboratory">
                <IconButton size="small" aria-label={`Edit ${row.name}`} onClick={() => { setForm(row); setFormError(''); setOpen(true); }}>
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Delete laboratory">
                <IconButton size="small" color="error" aria-label={`Delete ${row.name}`} onClick={() => setDeleteLab(row)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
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
          <Typography className="page-title">Laboratories</Typography>
          <Typography variant="body2" color="text.secondary">Rooms, capacity, operating hours, and assigned resources</Typography>
        </Box>
        {canManage && <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add New Laboratory</Button>}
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

      <Dialog open={Boolean(viewLab)} onClose={() => setViewLab(null)} fullWidth maxWidth="sm">
        <DialogTitle>{viewLab?.name} — Details</DialogTitle>
        <DialogContent dividers>
          {viewLab && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {[
                ['Building', viewLab.building],
                ['Room', viewLab.room_number],
                ['Capacity', viewLab.capacity],
                ['Computers', viewLab.total_computers],
                ['Opening Time', viewLab.opening_time],
                ['Closing Time', viewLab.closing_time],
                ['Responsible Technician', viewLab.responsible_technician],
                ['Operational Status', viewLab.operational_status],
                ['Availability', viewLab.is_locked ? 'Locked' : viewLab.operational_status === 'Operational' ? 'Available' : 'Unavailable'],
                ['Description', viewLab.description],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2">{value || '—'}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewLab(null)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{form.id ? 'Edit Laboratory' : 'Add New Laboratory'}</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Box className="form-grid">
            <TextField required label="Laboratory Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            <TextField required label="Building" value={form.building} onChange={(event) => setForm({ ...form, building: event.target.value })} />
            <TextField required label="Room Number" value={form.room_number} onChange={(event) => setForm({ ...form, room_number: event.target.value })} />
            <TextField required type="number" label="Capacity" value={form.capacity} onChange={(event) => setForm({ ...form, capacity: event.target.value })} />
            <TextField label="Responsible Technician" value={form.responsible_technician || ''} onChange={(event) => setForm({ ...form, responsible_technician: event.target.value })} />
            <TextField select label="Operational Status" value={form.operational_status} onChange={(event) => setForm({ ...form, operational_status: event.target.value })}>
              {STATUSES.map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
            </TextField>
            <TextField required type="time" label="Opening Time" value={form.opening_time} onChange={(event) => setForm({ ...form, opening_time: event.target.value })} InputLabelProps={{ shrink: true }} />
            <TextField required type="time" label="Closing Time" value={form.closing_time} onChange={(event) => setForm({ ...form, closing_time: event.target.value })} InputLabelProps={{ shrink: true }} />
            <TextField className="form-grid-full" label="Description" multiline minRows={2} value={form.description || ''} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save Laboratory'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteLab)} onClose={() => setDeleteLab(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete Laboratory?</DialogTitle>
        <DialogContent dividers>
          <Typography>Delete {deleteLab?.name}? Assigned computers will be marked In Stock.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteLab(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={remove}>Delete Laboratory</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
