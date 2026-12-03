import React from 'react';
import { Alert, Box, Grid, Paper, Typography, LinearProgress, useTheme } from '@mui/material';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts';
import { useStore } from '../store/useStore';

const COLORS = ['#168A52', '#2878B8', '#7C3AED', '#B77900', '#D14343', '#0891B2'];

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function ChartEmpty() {
  return (
    <Box className="empty-state" sx={{ height: '100%', minHeight: 0 }}>
      <Typography variant="body2" color="text.secondary">No data available for this chart yet.</Typography>
    </Box>
  );
}

function ChartCard({ title, children, height = 280 }) {
  const theme = useTheme();
  return (
    <Paper
      elevation={0}
      sx={{
        p: 3, borderRadius: 3,
        background: theme.palette.background.paper,
        border: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Typography variant="h6" fontFamily="'Inter', sans-serif" fontWeight={700} mb={2}>
        {title}
      </Typography>
      <Box height={height} minWidth={0} width="100%">{children}</Box>
    </Paper>
  );
}

export default function AnalyticsPage() {
  const theme = useTheme();
  const { usageLogs, computers, maintenanceJobs, reservations, loading, error } = useStore();
  const axisColor = theme.palette.text.secondary;
  const gridColor = theme.palette.divider;

  // ── Daily Usage (last 7 days) ─────────────────────────────────────────────
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return localDateString(d);
  });
  const dailyUsage = last7.map((date) => ({
    date: date.slice(5),
    sessions: usageLogs.filter((l) => l.date === date).length,
    minutes: usageLogs.filter((l) => l.date === date).reduce((s, l) => s + (l.duration || 0), 0),
  }));

  // ── Peak Hours ────────────────────────────────────────────────────────────
  const hourBuckets = {};
  usageLogs.forEach((log) => {
    const hour = log.startTime ? parseInt(log.startTime.split(':')[0], 10) : null;
    if (hour !== null) hourBuckets[hour] = (hourBuckets[hour] || 0) + 1;
  });
  const peakHours = Array.from({ length: 12 }, (_, i) => i + 7).map((h) => ({
    hour: `${h}:00`,
    sessions: hourBuckets[h] || 0,
  }));

  // ── Computer Status Distribution ─────────────────────────────────────────
  const statusDist = [
    { name: 'Available', value: computers.filter((c) => c.status === 'Available').length },
    { name: 'In Use', value: computers.filter((c) => c.status === 'In Use').length },
    { name: 'Under Maintenance', value: computers.filter((c) => c.status === 'Under Maintenance').length },
    { name: 'Out of Service', value: computers.filter((c) => c.status === 'Out of Service').length },
  ];

  // ── Maintenance by Type ───────────────────────────────────────────────────
  const maintTypes = {};
  maintenanceJobs.forEach((m) => { maintTypes[m.type] = (maintTypes[m.type] || 0) + 1; });
  const maintData = Object.entries(maintTypes).map(([type, count]) => ({ type, count }));

  // ── Usage per Computer ────────────────────────────────────────────────────
  const usagePerPC = computers.map((c) => ({
    name: c.name.replace('PC ', '').replace('Server ', 'Srv '),
    sessions: usageLogs.filter((l) => l.computerId === c.id).length,
    minutes: usageLogs.filter((l) => l.computerId === c.id).reduce((s, l) => s + (l.duration || 0), 0),
  }));

  // ── Reservation Trend ─────────────────────────────────────────────────────
  const resByDate = {};
  reservations.forEach((r) => { resByDate[r.date] = (resByDate[r.date] || 0) + 1; });
  const resData = Object.entries(resByDate).sort(([a], [b]) => a.localeCompare(b)).slice(-30).map(([date, count]) => ({
    date: date.slice(5), count,
  }));

  const tooltipStyle = {
    contentStyle: {
      background: theme.palette.background.paper,
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: 8,
      fontSize: 12,
    },
    labelStyle: { color: theme.palette.text.primary },
  };

  return (
    <Box>
      <Box className="page-header">
        <Typography className="page-title">Analytics</Typography>
      </Box>

      {loading && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={3}>
        {/* Daily Sessions */}
        <Grid item xs={12} md={8}>
          <ChartCard title="Daily Usage — Last 7 Days">
            {usageLogs.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyUsage}>
                <defs>
                  <linearGradient id="sessGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={theme.palette.primary.main} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={theme.palette.primary.main} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="minGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={theme.palette.secondary.main} stopOpacity={0.2} />
                    <stop offset="95%" stopColor={theme.palette.secondary.main} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="date" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip {...tooltipStyle} />
                <Legend />
                <Area type="monotone" dataKey="sessions" stroke={theme.palette.primary.main} fill="url(#sessGrad)" strokeWidth={2} name="Sessions" />
                <Area type="monotone" dataKey="minutes" stroke={theme.palette.secondary.main} fill="url(#minGrad)" strokeWidth={2} name="Minutes" />
              </AreaChart>
            </ResponsiveContainer>}
          </ChartCard>
        </Grid>

        {/* Status Distribution */}
        <Grid item xs={12} md={4}>
          <ChartCard title="Computer Status">
            {computers.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusDist}
                  cx="50%" cy="50%"
                  innerRadius={60} outerRadius={100}
                  paddingAngle={4}
                  dataKey="value"
                  label={false}
                  labelLine={false}
                >
                  {statusDist.map((_, i) => (
                    <Cell key={i} fill={[theme.palette.success.main, theme.palette.warning.main, theme.palette.error.main, '#64748B'][i]} />
                  ))}
                </Pie>
                <Tooltip {...tooltipStyle} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>}
          </ChartCard>
        </Grid>

        {/* Peak Hours */}
        <Grid item xs={12} md={6}>
          <ChartCard title="Peak Usage Hours">
            {usageLogs.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%">
              <BarChart data={peakHours}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="hour" tick={{ fill: axisColor, fontSize: 10 }} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} allowDecimals={false} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="sessions" name="Sessions" radius={[4, 4, 0, 0]}>
                  {peakHours.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>}
          </ChartCard>
        </Grid>

        {/* Usage per Computer */}
        <Grid item xs={12} md={6}>
          <ChartCard title="Sessions per Computer">
            {computers.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%">
              <BarChart data={usagePerPC} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis type="number" tick={{ fill: axisColor, fontSize: 11 }} allowDecimals={false} />
                <YAxis dataKey="name" type="category" tick={{ fill: axisColor, fontSize: 10 }} width={80} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="sessions" name="Sessions" fill={theme.palette.primary.main} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>}
          </ChartCard>
        </Grid>

        {/* Maintenance by Type */}
        <Grid item xs={12} md={4}>
          <ChartCard title="Maintenance by Type">
            {maintData.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={maintData} cx="50%" cy="50%"
                  outerRadius={95} paddingAngle={4}
                  dataKey="count" nameKey="type"
                  label={({ type, count }) => `${type}: ${count}`}
                >
                  {maintData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip {...tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>}
          </ChartCard>
        </Grid>

        {/* Reservation Trend */}
        <Grid item xs={12} md={8}>
          <ChartCard title="Reservation Trend">
            {resData.length === 0 ? <ChartEmpty /> : <ResponsiveContainer width="100%" height="100%">
              <LineChart data={resData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="date" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} allowDecimals={false} />
                <Tooltip {...tooltipStyle} />
                <Line
                  type="monotone" dataKey="count" name="Reservations"
                  stroke={theme.palette.success.main} strokeWidth={2.5}
                  dot={{ fill: theme.palette.success.main, r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>}
          </ChartCard>
        </Grid>
      </Grid>
    </Box>
  );
}
