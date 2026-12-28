import api from "./api";

export const leaveService = {
  async getMyLeaveRequests() {
    const response = await api.get("/leave-requests/me");
    return response.data;
  },

  async getAllLeaveRequests(params = {}) {
    const response = await api.get("/leave-requests", { params });
    return response.data;
  },

  async createLeaveRequest(data) {
    const response = await api.post("/leave-requests", data);
    return response.data;
  },

  async approveLeaveRequest(id) {
    const response = await api.patch(`/leave-requests/${id}/approve`);
    return response.data;
  },

  async rejectLeaveRequest(id, reason) {
    const response = await api.patch(`/leave-requests/${id}/reject`, { reason });
    return response.data;
  },

  async updateLeaveRequestStatus(id, status, note = "") {
    const response = await api.patch(`/leave-requests/${id}/status`, { status, note });
    return response.data;
  },

  async getApprovalConfig() {
    const response = await api.get("/leave-requests/approval-config");
    return response.data;
  },

  async updateApprovalConfig(steps) {
    const response = await api.put("/leave-requests/approval-config", { steps });
    return response.data;
  },

  async actOnApprovalStep(requestId, stepOrder, action, comment = "") {
    const response = await api.patch(`/leave-requests/${requestId}/steps/${stepOrder}`, {
      action,
      comment,
    });
    return response.data;
  },

  async cancelLeaveRequest(requestId) {
    const response = await api.delete(`/leave-requests/${requestId}/cancel`);
    return response.data;
  },

  async getMyLeaveBalance(year) {
    const response = await api.get("/leave-balances/me", { params: { year } });
    return response.data;
  },

  async getUserLeaveBalance(userId, year) {
    const response = await api.get(`/leave-balances/${userId}`, { params: { year } });
    return response.data;
  },

  async updateUserLeaveBalance(userId, data) {
    const response = await api.put(`/leave-balances/${userId}`, data);
    return response.data;
  },

  async getMySalaryEvaluation(fiscalYear) {
    const response = await api.get("/leave-balances/evaluation/me", {
      params: fiscalYear ? { fiscal_year: fiscalYear } : {},
    });
    return response.data;
  },

  async getUserSalaryEvaluation(userId, fiscalYear) {
    const response = await api.get(`/leave-balances/evaluation/${userId}`, {
      params: fiscalYear ? { fiscal_year: fiscalYear } : {},
    });
    return response.data;
  },

  async updateUserLateCount(userId, data) {
    const response = await api.put(`/leave-balances/evaluation/${userId}/late`, data);
    return response.data;
  },

  async downloadEvaluationExcel(params = {}) {
    const response = await api.get("/leave-balances/evaluation-report/excel", {
      params,
      responseType: "blob",
    });

    // ดึงชื่อไฟล์จาก Content-Disposition หรือตั้งค่าเริ่มต้น
    let filename = "แบบสรุปสถิติการขาด_ลา_มาสาย_มกส.xlsx";
    const disposition = response.headers?.["content-disposition"];
    if (disposition) {
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      if (utf8Match && utf8Match[1]) {
        filename = decodeURIComponent(utf8Match[1]);
      }
    }

    const blob = new Blob([response.data], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  async getLeaveCalendar(params = {}) {
    const response = await api.get("/leave-requests/calendar", { params });
    return response.data;
  },
};
