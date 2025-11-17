const heartRateValue = document.getElementById('heartRateValue');
const tempValue = document.getElementById('tempValue');
const alertBox = document.getElementById('alertBox');
const alertMessage = document.getElementById('alertMessage');
const refreshButton = document.getElementById('refreshButton');
const buttonText = document.getElementById('buttonText');
const logoutBtn = document.getElementById('logoutBtn');
const refreshHistoryBtn = document.getElementById('refreshHistoryBtn');
const historyTableBody = document.getElementById('historyTableBody');
const usernameDisplay = document.getElementById('username');

let heartRateChart, tempChart;

const API_URL = window.location.origin + '/api';
const UPDATE_INTERVAL = 5000;
const ABNORMAL_TEMP_THRESHOLD = 37.5;

const getAuthToken = () => localStorage.getItem('auth_token');

async function apiCall(endpoint, options = {}) {
  const token = getAuthToken();
  
  if (!token) {
    window.location.href = '/login';
    return null;
  }
  
  const defaultOptions = {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  };
  
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...defaultOptions,
    ...options,
    headers: { ...defaultOptions.headers, ...options.headers }
  });
  
  if (response.status === 401) {
    localStorage.clear();
    window.location.href = '/login';
    return null;
  }
  
  return response;
}

document.addEventListener('DOMContentLoaded', async () => {
  const token = getAuthToken();
  if (!token) {
    window.location.href = '/login';
    return;
  }

  const username = localStorage.getItem('username');
  if (username && usernameDisplay) {
    usernameDisplay.textContent = username;
  }
  
  initCharts();
  await updateDashboard();
  await loadAbnormalHistory();
  
  setInterval(updateDashboard, UPDATE_INTERVAL);

  logoutBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    
    if (typeof Swal !== 'undefined') {
      const result = await Swal.fire({
        title: 'Are you sure?',
        text: "Do you want to logout?",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#3b82f6',
        cancelButtonColor: '#ef4444',
        confirmButtonText: 'Yes, logout',
        cancelButtonText: 'Cancel'
      });

      if (result.isConfirmed) {
        await performLogout();
      }
    } else {
      const confirmed = confirm('Are you sure you want to logout?');
      if (confirmed) {
        await performLogout();
      }
    }
  });

  refreshButton.addEventListener('click', async () => {
    await updateDashboard();
  });

  refreshHistoryBtn.addEventListener('click', async () => {
    await loadAbnormalHistory();
  });
});

async function performLogout() {
  try {
    await apiCall('/logout', { method: 'POST' });
    localStorage.clear();
    
    if (typeof Swal !== 'undefined') {
      await Swal.fire({
        title: 'Logged Out!',
        text: 'You have been successfully logged out.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
    } else {
      alert('Successfully logged out!');
    }
    
    window.location.href = '/';
  } catch (error) {
    console.error('Logout error:', error);
  }
}

function initCharts() {
  const hrCtx = document.getElementById('heartRateChart').getContext('2d');
  heartRateChart = new Chart(hrCtx, {
    type: 'line',
    data: { 
      labels: [], 
      datasets: [{ 
        label: 'Heart Rate (BPM)', 
        data: [], 
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        fill: true,
        tension: 0.4
      }] 
    },
    options: { 
      responsive: true,
      scales: { y: { min: 40, max: 180 } }
    }
  });

  const tempCtx = document.getElementById('tempChart').getContext('2d');
  tempChart = new Chart(tempCtx, {
    type: 'line',
    data: { 
      labels: [], 
      datasets: [{ 
        label: 'Temperature (°C)', 
        data: [], 
        borderColor: '#f97316',
        backgroundColor: 'rgba(249, 115, 22, 0.1)',
        fill: true,
        tension: 0.4
      }] 
    },
    options: { 
      responsive: true,
      scales: { y: { min: 35, max: 42 } }
    }
  });
}

async function updateDashboard() {
  try {
    refreshButton.disabled = true;
    buttonText.textContent = 'Refreshing...';

    const response = await apiCall('/latest-data');
    
    if (!response || !response.ok) {
      throw new Error("Cannot fetch data");
    }

    const data = await response.json();
    
    heartRateValue.textContent = `${data.heart_rate} BPM`;
    tempValue.textContent = `${data.temperature.toFixed(1)} °C`;

    checkAlert(data);
    await updateCharts();
    
    console.log('✅ Dashboard updated');
    
  } catch (error) {
    console.error("❌ Error:", error.message);
    
    heartRateValue.textContent = '-- BPM';
    tempValue.textContent = '-- °C';
    
    if (alertBox) {
      alertBox.classList.remove('hidden');
      alertMessage.textContent = '⚠️ No sensor data available.';
    }
    
  } finally {
    refreshButton.disabled = false;
    buttonText.textContent = 'Refresh Data';
  }
}

function checkAlert(data) {
  if (data.is_abnormal) {
    alertBox.classList.remove('hidden');
    alertMessage.textContent = data.alert_message || 'Abnormal readings detected!';
  } else {
    alertBox.classList.add('hidden');
  }
}

async function updateCharts() {
  try {
    const response = await apiCall('/history?hours=24');
    
    if (!response || !response.ok) {
      return;
    }
    
    const records = await response.json();

    if (!records || records.length === 0) {
      return;
    }

    const labels = records.map(d => {
      const date = new Date(d.timestamp);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    });
    
    const hrData = records.map(d => d.heart_rate);
    const tempData = records.map(d => d.temperature);

    heartRateChart.data.labels = labels;
    heartRateChart.data.datasets[0].data = hrData;
    heartRateChart.update();

    tempChart.data.labels = labels;
    tempChart.data.datasets[0].data = tempData;
    tempChart.update();
    
  } catch (error) {
    console.error("Error updating charts:", error);
  }
}

async function loadAbnormalHistory() {
  try {
    refreshHistoryBtn.disabled = true;
    refreshHistoryBtn.textContent = 'Loading...';

    const response = await apiCall('/history?hours=168');
    
    if (!response || !response.ok) {
      throw new Error("Cannot fetch history");
    }
    
    const records = await response.json();

    const abnormalRecords = records.filter(r => r.temperature > ABNORMAL_TEMP_THRESHOLD);

    if (abnormalRecords.length === 0) {
      historyTableBody.innerHTML = '';
      document.getElementById('noHistoryMessage').classList.remove('hidden');
      document.getElementById('historyTableContainer').classList.add('hidden');
    } else {
      document.getElementById('noHistoryMessage').classList.add('hidden');
      document.getElementById('historyTableContainer').classList.remove('hidden');
      
      historyTableBody.innerHTML = '';
      
      abnormalRecords.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      
      abnormalRecords.slice(0, 10).forEach(record => {
        const row = document.createElement('tr');
        row.className = 'hover:bg-orange-50 transition';
        
        const date = new Date(record.timestamp);
        const formattedDate = date.toLocaleDateString('en-US', { 
          month: 'short', 
          day: 'numeric', 
          year: 'numeric' 
        });
        const formattedTime = date.toLocaleTimeString('en-US', { 
          hour: '2-digit', 
          minute: '2-digit' 
        });
        
        const tempClass = record.temperature > 38.5 ? 'text-red-600 font-bold' : 'text-orange-600 font-semibold';
        const statusBadge = record.temperature > 38.5 
          ? '<span class="px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs font-bold">CRITICAL</span>'
          : '<span class="px-2 py-1 bg-orange-100 text-orange-800 rounded-full text-xs font-bold">WARNING</span>';
        
        row.innerHTML = `
          <td class="px-6 py-4 whitespace-nowrap">
            <div class="text-sm font-medium text-gray-900">${formattedDate}</div>
            <div class="text-sm text-gray-500">${formattedTime}</div>
          </td>
          <td class="px-6 py-4 whitespace-nowrap">
            <div class="text-lg ${tempClass}">${record.temperature.toFixed(1)} °C</div>
          </td>
          <td class="px-6 py-4 whitespace-nowrap">
            <div class="text-sm text-gray-900">${record.heart_rate} BPM</div>
          </td>
          <td class="px-6 py-4 whitespace-nowrap">
            ${statusBadge}
          </td>
        `;
        
        historyTableBody.appendChild(row);
      });
    }
    
    console.log(`📋 Loaded ${abnormalRecords.length} abnormal temperature records`);
    
  } catch (error) {
    console.error("Error loading history:", error);
    historyTableBody.innerHTML = `
      <tr>
        <td colspan="4" class="px-6 py-4 text-center text-red-500">
          Failed to load history. Please try again.
        </td>
      </tr>
    `;
  } finally {
    refreshHistoryBtn.disabled = false;
    refreshHistoryBtn.textContent = 'Refresh';
  }
}