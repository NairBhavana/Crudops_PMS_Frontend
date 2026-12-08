
import { useState } from "react";
import {
    Download,
    FileText,
    CalendarDays,
    IndianRupee,
} from "lucide-react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { API_URLS, getAuthHeaders } from "../api";
import "./PaySlip.css";

interface PaySlipData {
    employee_name: string;
    employee_id: string | null;
    role: string;
    designation: string;
    joining_date: string | null;
    salary_month: string;
    salary_month_value: string;
    monthly_salary: string | null;
    generated_at?: string;
}

const SALARY_RELEASE_DAY = 10;

const getCurrentMonth = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}`;
};

// Current month is available only from the 10th.
// Before the 10th, the latest available month is the previous month.
const getLatestAvailableMonth = () => {
    const now = new Date();

    const availableDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
    );

    if (availableDate.getDate() < SALARY_RELEASE_DAY) {
        availableDate.setMonth(availableDate.getMonth() - 1);
    }

    const year = availableDate.getFullYear();
    const month = String(availableDate.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}`;
};

const isMonthAvailable = (month: string) => {
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
        return false;
    }

    return month <= getLatestAvailableMonth();
};

const getAvailabilityMessage = () => {
    const now = new Date();

    if (now.getDate() < SALARY_RELEASE_DAY) {
        return `The current month's payslip will be available from the ${SALARY_RELEASE_DAY}th. You can download payslips for previous months.`;
    }

    return "The current month's payslip is now available.";
};

const formatCurrency = (amount: string | number | null) => {
    if (amount === null || amount === undefined || amount === "") {
        return "Not available";
    }

    const value = Number(amount);

    if (!Number.isFinite(value)) {
        return "Not available";
    }

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(value);
};

const formatDate = (date: string | null) => {
    if (!date) return "Not available";

    const parsedDate = new Date(`${date}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) {
        return date;
    }

    return parsedDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
    });
};

const readResponse = async (response: Response) => {
    const responseText = await response.text();

    try {
        return responseText ? JSON.parse(responseText) : {};
    } catch {
        return {};
    }
};

function PaySlip() {
    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
    const [paySlip, setPaySlip] = useState<PaySlipData | null>(null);
    const [loading, setLoading] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState("");

    const latestAvailableMonth = getLatestAvailableMonth();
    const currentMonthAvailable = isMonthAvailable(getCurrentMonth());

    const fetchPaySlip = async () => {
        if (!selectedMonth) {
            setError("Please select a month.");
            return null;
        }

        // Frontend validation: block current/future months before salary release.
        if (!isMonthAvailable(selectedMonth)) {
            setPaySlip(null);
            setError(
                `This payslip is not available yet. Payslips are released on the ${SALARY_RELEASE_DAY}th of each month. Please select a previous month.`
            );
            return null;
        }

        setLoading(true);
        setError("");
        setPaySlip(null);

        try {
            const response = await fetch(
                `${API_URLS.MY_PAY_SLIP}?month=${encodeURIComponent(selectedMonth)}`,
                {
                    method: "GET",
                    headers: getAuthHeaders(),
                    cache: "no-store",
                }
            );

            const data = await readResponse(response);

            if (!response.ok) {
                throw new Error(
                    data?.error ||
                    data?.detail ||
                    "Unable to retrieve your payslip."
                );
            }

            if (
                data.monthly_salary === null ||
                data.monthly_salary === undefined ||
                data.monthly_salary === ""
            ) {
                throw new Error(
                    "Your salary has not been entered in your employee profile yet. Please contact HR."
                );
            }

            setPaySlip(data as PaySlipData);
            return data as PaySlipData;
        } catch (err) {
            const message =
                err instanceof Error
                    ? err.message
                    : "Unable to retrieve your payslip.";

            setError(message);
            return null;
        } finally {
            setLoading(false);
        }
    };

    const drawPaySlipOnLetterhead = async (data: PaySlipData) => {
        const templateResponse = await fetch("/PAY%20SLIP.pdf", {
            cache: "no-store",
        });

        if (!templateResponse.ok) {
            throw new Error(
                'Letterhead not found. Place "PAY SLIP.pdf" inside the frontend public folder.'
            );
        }

        const templateBytes = await templateResponse.arrayBuffer();

        const pdfHeader = new TextDecoder().decode(
            templateBytes.slice(0, 5)
        );

        if (pdfHeader !== "%PDF-") {
            throw new Error(
                'The letterhead file is not a valid PDF. Check that "PAY SLIP.pdf" is the original PDF inside the frontend public folder.'
            );
        }

        const pdfDocument = await PDFDocument.load(templateBytes);

        const page = pdfDocument.getPages()[0];

        if (!page) {
            throw new Error("The payslip letterhead is empty.");
        }

        const { width, height } = page.getSize();

        const regularFont = await pdfDocument.embedFont(
            StandardFonts.Helvetica
        );

        const boldFont = await pdfDocument.embedFont(
            StandardFonts.HelveticaBold
        );

        const dark = rgb(0.16, 0.19, 0.23);
        const muted = rgb(0.39, 0.43, 0.48);
        const gold = rgb(0.88, 0.67, 0.08);
        const lightGold = rgb(1, 0.97, 0.87);
        const border = rgb(0.88, 0.87, 0.82);

        const left = width * 0.14;
        const right = width * 0.86;
        const contentWidth = right - left;

        const drawLabel = (
            label: string,
            value: string,
            x: number,
            y: number
        ) => {
            page.drawText(label.toUpperCase(), {
                x,
                y,
                size: 7,
                font: boldFont,
                color: muted,
            });

            page.drawText(value || "-", {
                x,
                y: y - 14,
                size: 10,
                font: regularFont,
                color: dark,
            });
        };

        // EMPLOYEE DETAILS

        page.drawText("EMPLOYEE DETAILS", {
            x: left,
            y: height * 0.735,
            size: 10,
            font: boldFont,
            color: dark,
        });

        page.drawLine({
            start: {
                x: left,
                y: height * 0.724,
            },
            end: {
                x: right,
                y: height * 0.724,
            },
            thickness: 1,
            color: gold,
        });

        const firstColumn = left;
        const secondColumn = width * 0.53;

        drawLabel(
            "Employee Name",
            data.employee_name,
            firstColumn,
            height * 0.695
        );

        drawLabel(
            "Employee ID",
            data.employee_id || "-",
            secondColumn,
            height * 0.695
        );

        drawLabel(
            "Role",
            data.role || "-",
            firstColumn,
            height * 0.635
        );

        drawLabel(
            "Designation",
            data.designation || "-",
            secondColumn,
            height * 0.635
        );

        drawLabel(
            "Date of Joining",
            formatDate(data.joining_date),
            firstColumn,
            height * 0.575
        );

        drawLabel(
            "Salary Month",
            data.salary_month,
            secondColumn,
            height * 0.575
        );

        // SALARY DETAILS

        const tableTop = height * 0.485;
        const rowHeight = 23;
        const firstColumnWidth = contentWidth * 0.68;

        page.drawText("SALARY DETAILS", {
            x: left,
            y: tableTop + 20,
            size: 10,
            font: boldFont,
            color: dark,
        });

        page.drawRectangle({
            x: left,
            y: tableTop - rowHeight,
            width: contentWidth,
            height: rowHeight,
            color: lightGold,
            borderColor: border,
            borderWidth: 0.7,
        });

        page.drawText("Description", {
            x: left + 10,
            y: tableTop - 15,
            size: 9,
            font: boldFont,
            color: dark,
        });

        page.drawText("Amount (INR)", {
            x: left + firstColumnWidth + 10,
            y: tableTop - 15,
            size: 9,
            font: boldFont,
            color: dark,
        });

        const salary = Number(data.monthly_salary);

        if (!Number.isFinite(salary)) {
            throw new Error("The employee salary is not a valid number.");
        }

        const salaryText = salary.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });

        page.drawRectangle({
            x: left,
            y: tableTop - rowHeight * 2,
            width: contentWidth,
            height: rowHeight,
            color: rgb(1, 1, 1),
            borderColor: border,
            borderWidth: 0.7,
        });

        page.drawText("Monthly Salary", {
            x: left + 10,
            y: tableTop - rowHeight - 15,
            size: 9,
            font: regularFont,
            color: dark,
        });

        page.drawText(salaryText, {
            x: left + firstColumnWidth + 10,
            y: tableTop - rowHeight - 15,
            size: 9,
            font: regularFont,
            color: dark,
        });

        page.drawRectangle({
            x: left,
            y: tableTop - rowHeight * 3,
            width: contentWidth,
            height: rowHeight,
            color: lightGold,
            borderColor: border,
            borderWidth: 0.7,
        });

        page.drawText("Total Salary", {
            x: left + 10,
            y: tableTop - rowHeight * 2 - 15,
            size: 9,
            font: boldFont,
            color: dark,
        });

        page.drawText(salaryText, {
            x: left + firstColumnWidth + 10,
            y: tableTop - rowHeight * 2 - 15,
            size: 9,
            font: boldFont,
            color: dark,
        });

        // DOWNLOAD PDF

        const pdfBytes = await pdfDocument.save();

        const blob = new Blob([pdfBytes as BlobPart], {
            type: "application/pdf",
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `Payslip_${data.employee_id || "Employee"}_${data.salary_month_value}.pdf`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        window.setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    };

    const handleGenerate = async () => {
        if (!isMonthAvailable(selectedMonth)) {
            setPaySlip(null);
            setError(
                `This payslip is not available yet. It will be available from the ${SALARY_RELEASE_DAY}th of the selected month.`
            );
            return;
        }

        const data = await fetchPaySlip();

        if (!data) return;

        setDownloading(true);
        setError("");

        try {
            await drawPaySlipOnLetterhead(data);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to generate the PDF."
            );
        } finally {
            setDownloading(false);
        }
    };

    const handleDownloadExisting = async () => {
        if (!paySlip || !isMonthAvailable(paySlip.salary_month_value)) {
            setError("This payslip is not available for download yet.");
            return;
        }

        setDownloading(true);
        setError("");

        try {
            await drawPaySlipOnLetterhead(paySlip);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to download the payslip."
            );
        } finally {
            setDownloading(false);
        }
    };

    return (
        <main className="payslip-page">
            <div className="payslip-page-heading">
                <div>
                    <span className="payslip-eyebrow">
                        EMPLOYEE SERVICES
                    </span>

                    <h1>My Pay Slip</h1>

                    <p>
                        Select a month to view and download your salary slip.
                    </p>
                </div>

                <div className="payslip-heading-icon">
                    <FileText size={27} />
                </div>
            </div>

            <section className="payslip-selector-card">
                <div className="payslip-selector-title">
                    <div className="payslip-selector-icon">
                        <CalendarDays size={20} />
                    </div>

                    <div>
                        <h2>Select Salary Month</h2>
                        <p>
                            Choose the month for which you need your payslip.
                        </p>
                    </div>
                </div>

                <div className="payslip-selector-controls">
                    <div className="payslip-month-field">
                        <label htmlFor="payslip-month">
                            Salary Month
                        </label>

                        <input
                            id="payslip-month"
                            type="month"
                            value={selectedMonth}
                            max={latestAvailableMonth}
                            onChange={(event) => {
                                setSelectedMonth(event.target.value);
                                setPaySlip(null);
                                setError("");
                            }}
                        />
                    </div>

                    <button
                        type="button"
                        className="payslip-generate-button"
                        onClick={handleGenerate}
                        disabled={
                            loading ||
                            downloading ||
                            !selectedMonth ||
                            !isMonthAvailable(selectedMonth)
                        }
                    >
                        {loading
                            ? "Loading..."
                            : downloading
                                ? "Preparing PDF..."
                                : (
                                    <>
                                        <Download size={17} />
                                        Generate Pay Slip
                                    </>
                                )}
                    </button>
                </div>

                <div className="payslip-availability-info">
                    <CalendarDays size={15} />
                    <span>{getAvailabilityMessage()}</span>
                </div>

                {error && (
                    <div className="payslip-error">
                        {error}
                    </div>
                )}
            </section>

            {paySlip && (
                <section className="payslip-preview-card">
                    <div className="payslip-preview-heading">
                        <div>
                            <span className="payslip-eyebrow">
                                GENERATED PAY SLIP
                            </span>

                            <h2>{paySlip.salary_month}</h2>
                        </div>

                        <span className="payslip-ready-status">
                            Ready
                        </span>
                    </div>

                    <div className="payslip-employee-grid">
                        <div>
                            <span>Employee Name</span>
                            <strong>{paySlip.employee_name}</strong>
                        </div>

                        <div>
                            <span>Employee ID</span>
                            <strong>{paySlip.employee_id || "-"}</strong>
                        </div>

                        <div>
                            <span>Role</span>
                            <strong>{paySlip.role || "-"}</strong>
                        </div>

                        <div>
                            <span>Designation</span>
                            <strong>{paySlip.designation || "-"}</strong>
                        </div>

                        <div>
                            <span>Date of Joining</span>
                            <strong>
                                {formatDate(paySlip.joining_date)}
                            </strong>
                        </div>

                        <div>
                            <span>Salary Month</span>
                            <strong>{paySlip.salary_month}</strong>
                        </div>
                    </div>

                    <div className="payslip-salary-heading">
                        <IndianRupee size={19} />
                        Salary Details
                    </div>

                    <div className="payslip-table-wrapper">
                        <table className="payslip-table">
                            <thead>
                                <tr>
                                    <th>Description</th>
                                    <th>Amount</th>
                                </tr>
                            </thead>

                            <tbody>
                                <tr>
                                    <td>Monthly Salary</td>
                                    <td>
                                        {formatCurrency(paySlip.monthly_salary)}
                                    </td>
                                </tr>

                                <tr className="payslip-total-row">
                                    <td>Total Salary</td>
                                    <td>
                                        {formatCurrency(paySlip.monthly_salary)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <div className="payslip-preview-footer">
                        <span>
                            Your payslip is ready to download.
                        </span>

                        <button
                            type="button"
                            onClick={handleDownloadExisting}
                            disabled={downloading}
                        >
                            <Download size={17} />
                            {downloading
                                ? "Preparing..."
                                : "Download PDF"}
                        </button>
                    </div>
                </section>
            )}
        </main>
    );
}

export default PaySlip;
