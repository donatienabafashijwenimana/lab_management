import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, Typography, Chip, IconButton, Tooltip,
  Grid, Divider, List, ListItem, ListItemText, useTheme, Alert,
  FormHelperText,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import VisibilityIcon from '@mui/icons-material/Visibility';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { api } from '../api/client';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  inventoryId: '', name: '', type: 'Desktop', os: 'Windows 11', condition: 'Good',
  status: 'Available', location: '', laboratoryId: 'stock', processor: '', ram: '', storage: '',
  display: '', software: '', image: null, purchaseDate: '',
};

const EMPTY_RES_FORM = {
  computerId: '', studentName: '', studentEmail: '',
  date: '', startTime: '', endTime: '', purpose: '', status: 'Pending',
};

const TYPES = ['Desktop', 'Laptop', 'Server', 'Workstation'];
const OS_OPTIONS = ['Windows 11', 'Windows 10', 'Ubuntu 22.04', 'Ubuntu 20.04', 'macOS', 'Ubuntu Server 22.04'];
const CONDITIONS = ['Excellent', 'Good', 'Fair', 'Poor'];
const STATUSES = ['Available', 'In Use', 'Under Maintenance'];

function validate(form) {
  const errs = {};
  if (!form.inventoryId) errs.inventoryId = 'Required';
  else if (!/^[A-Z0-9\-]+$/.test(form.inventoryId)) errs.inventoryId = 'Use uppercase letters, numbers, hyphens only';
  if (!form.name) errs.name = 'Required';
  if (!form.location) errs.location = 'Required';
  if (!form.processor) errs.processor = 'Required';
  if (!form.ram) errs.ram = 'Required';
  if (!form.storage) errs.storage = 'Required';
  return errs;
}

function validateRes(form) {
  const errs = {};
  if (!form.studentName.trim()) errs.studentName = 'Required';
  if (!form.studentEmail.trim()) errs.studentEmail = 'Required';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.studentEmail)) errs.studentEmail = 'Invalid email format';
  if (!form.date) errs.date = 'Required';
  if (!form.startTime) errs.startTime = 'Required';
  if (!form.endTime) errs.endTime = 'Required';
  else if (form.startTime && form.endTime && form.endTime <= form.startTime) errs.endTime = 'End time must be after start time';
  if (!form.purpose.trim()) errs.purpose = 'Required';
  return errs;
}

export default function ComputersPage() {
  const theme = useTheme();
  const { computers, loading, error: dataError, addComputer, updateComputer, deleteComputer, currentUser, addReservation, hasConflict } = useStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canEdit = currentUser?.role === 'admin';
  const canReserve = ['staff', 'student'].includes(currentUser?.role);
  const userRole = currentUser?.role;
  const laboratoryFilterId = userRole === 'student' ? null : searchParams.get('laboratoryId');

  const [viewPC, setViewPC] = useState(null);
  const [editPC, setEditPC] = useState(null); // null = closed, {} = new, {id,...} = edit
  const [deleteId, setDeleteId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [imgError, setImgError] = useState('');

  const [resDlgOpen, setResDlgOpen] = useState(false);
  const [resForm, setResForm] = useState(EMPTY_RES_FORM);
  const [resErrors, setResErrors] = useState({});
  const [resConflictErr, setResConflictErr] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');
  const [resSaving, setResSaving] = useState(false);
  const [laboratories, setLaboratories] = useState([]);
  const [laboratoryLocked, setLaboratoryLocked] = useState(false);
  const [returnToOnCancel, setReturnToOnCancel] = useState(null);
  const selectedLaboratory = laboratories.find((lab) => String(lab.id) === laboratoryFilterId);

  const fileRef = useRef();

  useEffect(() => {
    if (!userRole || userRole === 'student') {
      setLaboratories([]);
      return undefined;
    }

    let active = true;
    api.get('/laboratories')
      .then((data) => { if (active) setLaboratories(data.items); })
      .catch((err) => { if (active) setSaveErr(err.message); });
    return () => { active = false; };
  }, [userRole]);

  const openAdd = useCallback((lockLaboratory = false) => {
    setForm({ ...EMPTY_FORM, laboratoryId: laboratoryFilterId || 'stock' });
    setLaboratoryLocked(lockLaboratory);
    setReturnToOnCancel(null);
    setErrors({});
    setImgError('');
    setSaveErr('');
    setImageFile(null);
    setEditPC({});
  }, [laboratoryFilterId]);
  useEffect(() => {
    if (!canEdit || searchParams.get('addComputer') !== '1') return;
    const requestedReturnTo = searchParams.get('returnTo');
    const safeReturnTo = requestedReturnTo?.startsWith('/') && !requestedReturnTo.startsWith('//')
      ? requestedReturnTo
      : null;
    openAdd(true);
    setReturnToOnCancel(safeReturnTo);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('addComputer');
    nextParams.delete('returnTo');
    setSearchParams(nextParams, { replace: true });
  }, [canEdit, openAdd, searchParams, setSearchParams]);

  const cancelComputerForm = () => {
    const returnTo = editPC?.id ? null : returnToOnCancel;
    setEditPC(null);
    setLaboratoryLocked(false);
    setReturnToOnCancel(null);
    if (returnTo) navigate(returnTo);
  };

  const openEdit = (pc) => {
    setForm({
      ...pc,
      laboratoryId: pc.laboratoryId === null || pc.laboratoryId === undefined
        ? 'stock'
        : String(pc.laboratoryId),
      software: Array.isArray(pc.software) ? pc.software.join(', ') : pc.software,
    });
    setLaboratoryLocked(false);
    setReturnToOnCancel(null);
    setErrors({}); setImgError(''); setSaveErr(''); setImageFile(null); setEditPC(pc);
  };

  const handleSave = async () => {
    const errs = validate(form);
    setErrors(errs);
    setSaveErr('');
    if (Object.keys(errs).length > 0) return;

    const payload = {
      inventoryId: form.inventoryId,
      name: form.name,
      type: form.type,
      os: form.os,
      condition: form.condition,
      status: form.status,
      location: form.location,
      laboratoryId: form.laboratoryId === 'stock' ? null : Number(form.laboratoryId),
      processor: form.processor,
      ram: form.ram,
      storage: form.storage,
      display: form.display,
      purchaseDate: form.purchaseDate,
      software: form.software ? form.software.split(',').map((s) => s.trim()).filter(Boolean) : [],
    };

    let body = payload;
    if (imageFile) {
      body = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        if (value === null || value === undefined) return;
        body.append(key, Array.isArray(value) ? value.join(', ') : String(value));
      });
      body.append('image', imageFile);
    }

    setSaving(true);
    try {
      if (editPC?.id) {
        await updateComputer(editPC.id, body);
      } else {
        await addComputer(body);
      }
      setEditPC(null);
      setImageFile(null);
    } catch (err) {
      setSaveErr(err.message);
      if (err.details && Object.keys(err.details).length > 0) setErrors(err.details);
    } finally {
      setSaving(false);
    }
  };

  const handleReserveOpen = (pc) => {
    setResForm({
      ...EMPTY_RES_FORM,
      computerId: pc.id,
      studentName: currentUser?.name || '',
      studentEmail: currentUser?.email || '',
    });
    setResErrors({});
    setResConflictErr('');
    setResDlgOpen(true);
  };

  const handleReserveSave = async () => {
    const errs = validateRes(resForm);
    setResErrors(errs);
    setResConflictErr('');
    if (Object.keys(errs).length > 0) return;

    const conflict = hasConflict(resForm.computerId, resForm.date, resForm.startTime, resForm.endTime);
    if (conflict) {
      setResConflictErr(`⚠️ Time conflict! This computer is already booked for the selected slot.`);
      return;
    }

    setResSaving(true);
    try {
      await addReservation(resForm);
      setResDlgOpen(false);
    } catch (err) {
      setResConflictErr(err.message);
      if (err.details && Object.keys(err.details).length > 0) setResErrors(err.details);
    } finally {
      setResSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteErr('');
    try {
      await deleteComputer(deleteId);
      setDeleteId(null);
    } catch (err) {
      setDeleteErr(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) { setImgError('Invalid file type. Use JPEG, PNG, WEBP or GIF.'); return; }
    if (file.size > 5 * 1024 * 1024) { setImgError('Image must be under 5 MB.'); return; }
    setImgError('');
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setForm((f) => ({ ...f, image: ev.target.result }));
    reader.readAsDataURL(file);
  };

  const statusClass = (s) =>
    s === 'Available' ? 'status-available' : s === 'In Use' ? 'status-in-use' : 'status-maintenance';

  const columns = [
    { field: 'inventoryId', headerName: 'Inventory ID', width: 140 },
    { field: 'name', headerName: 'Name', flex: 1, minWidth: 130 },
    { field: 'type', headerName: 'Type', width: 110 },
    {
      field: 'status', headerName: 'Status', width: 160,
      renderCell: ({ value }) => (
        <Chip label={value} size="small" className={statusClass(value)} />
      ),
    },
    ...(userRole !== 'student'
      ? [{ field: 'laboratoryName', headerName: 'Laboratory / Storage', flex: 1, minWidth: 160 }]
      : []),
    {
      field: 'actions', headerName: 'Actions', width: canEdit ? 170 : canReserve ? 100 : 60, sortable: false, filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center">
          <Tooltip title="View Details">
            <IconButton size="small" aria-label={`View ${row.name} details`} onClick={() => setViewPC(row)}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canReserve && row.status === 'Available' && (
            <Tooltip title="Reserve Computer">
              <IconButton
                size="small"
                aria-label={`Reserve ${row.name}`}
                onClick={() => handleReserveOpen(row)}
              >
                <EventAvailableIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {canEdit && (
            <>
              <Tooltip title="Edit">
                <IconButton size="small" aria-label={`Edit ${row.name}`} onClick={() => openEdit(row)}>
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Delete">
                <IconButton size="small" color="error" aria-label={`Delete ${row.name}`} onClick={() => { setDeleteErr(''); setDeleteId(row.id); }}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      ),
    },
  ];

 
  const laboratoryComputers = laboratoryFilterId
    ? computers.filter((computer) => String(computer.laboratoryId) === laboratoryFilterId)
    : computers;
  const displayComputers = ['student', 'staff'].includes(currentUser?.role)
    ? laboratoryComputers.filter((computer) => computer.status === 'Available')
    : laboratoryComputers;

  return (
    <Box>
      <Box className="page-header">
        <Box>
          <Typography className="page-title">Computers</Typography>
          {laboratoryFilterId && (
            <Typography variant="body2" color="text.secondary">
              {selectedLaboratory ? `In ${selectedLaboratory.name}` : 'Filtered by laboratory'}
            </Typography>
          )}
        </Box>
        {laboratoryFilterId && (
          <Button onClick={() => navigate('/computers', { replace: true })}>Show All Computers</Button>
        )}
        {canEdit && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>
            Add New Computer
          </Button>
        )}
      </Box>

      {dataError && <Alert severity="error" sx={{ mb: 2 }}>{dataError}</Alert>}
      <Box className="data-grid-shell" sx={{ background: theme.palette.background.paper, borderColor: theme.palette.divider }}>
        <DataGrid
          rows={displayComputers}
          columns={columns}
          loading={loading}
          slots={{ toolbar: DataGridToolbar, noRowsOverlay: EmptyGridOverlay }}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          disableRowSelectionOnClick
          sx={{ border: 'none' }}
        />
      </Box>

      {/* ── View Dialog ───────────────────────────────────────────────── */}
      <Dialog open={!!viewPC} onClose={() => setViewPC(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>
          {viewPC?.name} — Details
        </DialogTitle>
        <DialogContent dividers>
          {viewPC && (
            <Grid container spacing={2}>
              {viewPC.image && (
                <Grid item xs={12}>
                  <Box component="img" src={viewPC.image} alt={viewPC.name}
                    sx={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 2 }} />
                </Grid>
              )}
              <Grid item xs={12} sm={6}>
                <Typography variant="overline" color="text.secondary">Specs</Typography>
                {[
                  ['Inventory ID', viewPC.inventoryId],
                  ['Type', viewPC.type],
                  ['OS', viewPC.os],
                  ['Processor', viewPC.processor],
                  ['RAM', viewPC.ram],
                  ['Storage', viewPC.storage],
                  ['Display', viewPC.display],
                  ...(userRole !== 'student' ? [['Laboratory / Storage', viewPC.laboratoryName || 'In Stock']] : []),
                  ['Location', viewPC.location],
                  ['Condition', viewPC.condition],
                  ['Purchase Date', viewPC.purchaseDate],
                ].map(([k, v]) => (
                  <Box key={k} display="flex" justifyContent="space-between" py={0.4}>
                    <Typography variant="body2" color="text.secondary">{k}</Typography>
                    <Typography variant="body2" fontWeight={600}>{v}</Typography>
                  </Box>
                ))}
              </Grid>
              <Grid item xs={12} sm={6}>
                {canEdit && (
                  <>
                    <Typography variant="overline" color="text.secondary">Software Installed</Typography>
                    <Box display="flex" flexWrap="wrap" gap={0.5} mt={1} mb={2}>
                      {(viewPC.software || []).map((s) => (
                        <Chip key={s} label={s} size="small" variant="outlined" />
                      ))}
                    </Box>
                  </>
                )}
                <Divider sx={{ my: 1 }} />
                <Typography variant="overline" color="text.secondary">Current Session</Typography>
                {viewPC.currentUser ? (
                  <Box>
                    <Typography variant="body2" fontWeight={600}>{viewPC.currentUser.name}</Typography>
                    <Typography variant="caption" color="text.secondary">Since {viewPC.currentUser.sessionStart}</Typography>
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">No active session</Typography>
                )}
                {currentUser?.role !== 'staff' && (
                  <>
                    <Divider sx={{ my: 1 }} />
                    <Typography variant="overline" color="text.secondary">Maintenance History</Typography>
                    {(viewPC.maintenanceHistory || []).length === 0 ? (
                      <Typography variant="body2" color="text.secondary">No history</Typography>
                    ) : (
                      <List dense disablePadding>
                        {viewPC.maintenanceHistory.map((h, i) => (
                          <ListItem key={i} disablePadding>
                            <ListItemText
                              primary={`${h.date} — ${h.type}`}
                              secondary={h.notes}
                              primaryTypographyProps={{ variant: 'caption', fontWeight: 700 }}
                              secondaryTypographyProps={{ variant: 'caption' }}
                            />
                          </ListItem>
                        ))}
                      </List>
                    )}
                  </>
                )}
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewPC(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* ── Add/Edit Dialog ───────────────────────────────────────────── */}
      <Dialog open={!!editPC} onClose={() => !saving && cancelComputerForm()} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>
          {editPC?.id ? 'Edit Computer' : 'Add New Computer'}
        </DialogTitle>
        <DialogContent dividers>
          {saveErr && <Alert severity="error" sx={{ mb: 2 }}>{saveErr}</Alert>}
          <Grid container spacing={2} mt={0}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Inventory ID *" fullWidth value={form.inventoryId}
                onChange={(e) => setForm((f) => ({ ...f, inventoryId: e.target.value.toUpperCase() }))}
                error={!!errors.inventoryId} helperText={errors.inventoryId || 'e.g. INV-2024-006'}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Computer Name *" fullWidth value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                error={!!errors.name} helperText={errors.name}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select label="Type" fullWidth value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                {TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select label="OS" fullWidth value={form.os} onChange={(e) => setForm((f) => ({ ...f, os: e.target.value }))}>
                {OS_OPTIONS.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select label="Condition" fullWidth value={form.condition} onChange={(e) => setForm((f) => ({ ...f, condition: e.target.value }))}>
                {CONDITIONS.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select label="Status" fullWidth value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField
                select
                label="Laboratory or Storage *"
                fullWidth
                value={form.laboratoryId}
                disabled={laboratoryLocked}
                onChange={(e) => setForm((f) => ({ ...f, laboratoryId: e.target.value }))}
                helperText={laboratoryLocked
                  ? 'This computer will be added to the selected laboratory.'
                  : 'Choose a registered laboratory or mark the computer as In Stock.'}
              >
                <MenuItem value="stock">In Stock</MenuItem>
                {laboratories.map((laboratory) => (
                  <MenuItem key={laboratory.id} value={String(laboratory.id)}>
                    {laboratory.name} — {laboratory.building}, {laboratory.room_number}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Location *" fullWidth value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                error={!!errors.location} helperText={errors.location || 'Specific position, e.g. Row 1 or storage shelf'}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Processor *" fullWidth value={form.processor}
                onChange={(e) => setForm((f) => ({ ...f, processor: e.target.value }))}
                error={!!errors.processor} helperText={errors.processor} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField label="RAM *" fullWidth value={form.ram}
                onChange={(e) => setForm((f) => ({ ...f, ram: e.target.value }))}
                error={!!errors.ram} helperText={errors.ram || 'e.g. 16 GB'} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField label="Storage *" fullWidth value={form.storage}
                onChange={(e) => setForm((f) => ({ ...f, storage: e.target.value }))}
                error={!!errors.storage} helperText={errors.storage || 'e.g. 512 GB SSD'} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Display" fullWidth value={form.display}
                onChange={(e) => setForm((f) => ({ ...f, display: e.target.value }))} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Purchase Date" type="date" fullWidth value={form.purchaseDate}
                onChange={(e) => setForm((f) => ({ ...f, purchaseDate: e.target.value }))}
                InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12}>
              <TextField label="Software (comma-separated)" fullWidth multiline rows={2}
                value={form.software}
                onChange={(e) => setForm((f) => ({ ...f, software: e.target.value }))}
                helperText="e.g. VS Code, Python 3.11, Node.js" />
            </Grid>
            <Grid item xs={12}>
              <input type="file" accept="image/*" ref={fileRef} style={{ display: 'none' }} onChange={handleImageUpload} />
              <Box
                className="upload-area"
                onClick={() => fileRef.current.click()}
                sx={{ borderColor: theme.palette.divider, '&:hover': { borderColor: theme.palette.primary.main } }}
              >
                <CloudUploadIcon sx={{ opacity: 0.5 }} />
                <Typography variant="body2" color="text.secondary" mt={1}>
                  Click to upload computer image
                </Typography>
                <Typography variant="caption" color="text.secondary">JPEG, PNG, WEBP, GIF · max 5 MB</Typography>
                {form.image && <Box component="img" src={form.image} alt="preview" sx={{ maxHeight: 150, mt: 1, borderRadius: 1 }} />}
              </Box>
              {imgError && <FormHelperText error>{imgError}</FormHelperText>}
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={cancelComputerForm} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : editPC?.id ? 'Save Changes' : 'Add Computer'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Delete Confirm ─────────────────────────────────────────────── */}
      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          {deleteErr && <Alert severity="error" sx={{ mb: 2 }}>{deleteErr}</Alert>}
          <Typography>Are you sure you want to delete this computer? All related reservations, logs, and maintenance jobs will also be removed.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteId(null)} disabled={deleting}>Cancel</Button>
          <Button color="error" variant="contained" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Reservation Dialog ────────────────────────────────────────── */}
      <Dialog open={resDlgOpen} onClose={() => setResDlgOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>
          Submit Reservation Request
        </DialogTitle>
        <DialogContent dividers>
          {resConflictErr && <Alert severity="error" sx={{ mb: 2 }}>{resConflictErr}</Alert>}
          <Grid container spacing={2} mt={0}>
            <Grid item xs={12} sm={6}>
              <TextField label="Name *" fullWidth value={resForm.studentName}
                InputProps={{ readOnly: true }}
                error={!!resErrors.studentName}
                helperText={resErrors.studentName || 'From your signed-in account'} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Email *" fullWidth value={resForm.studentEmail}
                InputProps={{ readOnly: true }}
                error={!!resErrors.studentEmail}
                helperText={resErrors.studentEmail || 'From your signed-in account'}
                type="email" />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField label="Date *" type="date" fullWidth value={resForm.date}
                onChange={(e) => { setResForm((f) => ({ ...f, date: e.target.value })); setResConflictErr(''); }}
                InputLabelProps={{ shrink: true }}
                error={!!resErrors.date} helperText={resErrors.date} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField label="Start Time *" type="time" fullWidth value={resForm.startTime}
                onChange={(e) => { setResForm((f) => ({ ...f, startTime: e.target.value })); setResConflictErr(''); }}
                InputLabelProps={{ shrink: true }}
                error={!!resErrors.startTime} helperText={resErrors.startTime} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField label="End Time *" type="time" fullWidth value={resForm.endTime}
                onChange={(e) => { setResForm((f) => ({ ...f, endTime: e.target.value })); setResConflictErr(''); }}
                InputLabelProps={{ shrink: true }}
                error={!!resErrors.endTime} helperText={resErrors.endTime} />
            </Grid>
            <Grid item xs={12}>
              <TextField label="Purpose *" fullWidth multiline rows={2} value={resForm.purpose}
                onChange={(e) => setResForm((f) => ({ ...f, purpose: e.target.value }))}
                error={!!resErrors.purpose} helperText={resErrors.purpose} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResDlgOpen(false)} disabled={resSaving}>Cancel</Button>
          <Button variant="contained" onClick={handleReserveSave} disabled={resSaving}>
            {resSaving ? 'Submitting…' : 'Submit Request'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
