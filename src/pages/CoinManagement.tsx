
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URLS, getAuthHeaders } from "../api";
import "./CoinManagement.css";

interface Task {
    id: number;
    title?: string;
    project?: number | string | {
        id?: number;
        project_name?: string;
        name?: string;
        title?: string;
    } | null;
    project_name?: string;
    assigned_to: number;
    assigned_to_name?: string;
    assigned_to_username?: string;
    status: string;
    parent_task: number | null;
    coin_reward?: number;
}

interface Employee {
    id: number;
    first_name?: string;
    last_name?: string;
    name?: string;
    full_name?: string;
    username?: string;
    employee_id?: string;
    role?: string;
    user?: {
        first_name?: string;
        last_name?: string;
        username?: string;
    };
}

interface Project {
    id: number;
    project_name?: string;
    name?: string;
    title?: string;
    team_members?: Array<number | string | { id?: number | string }>;
}

interface EmployeeSummary {
    id: number;
    name: string;
    username: string;
    employeeCode: string;
    totalCoins: number;
    projectCount: number;
    taskCount: number;
}

function getArray<T>(data: unknown): T[] {
    if (Array.isArray(data)) return data as T[];

    if (data && typeof data === "object") {
        const result = data as Record<string, unknown>;

        for (const key of [
            "results",
            "data",
            "employees",
            "projects",
            "tasks",
        ]) {
            if (Array.isArray(result[key])) {
                return result[key] as T[];
            }
        }
    }

    return [];
}

function getEmployeeName(employee: Employee): string {
    const firstName =
        employee.first_name || employee.user?.first_name || "";
    const lastName =
        employee.last_name || employee.user?.last_name || "";

    return (
        employee.full_name ||
        employee.name ||
        `${firstName} ${lastName}`.trim() ||
        employee.username ||
        employee.user?.username ||
        `Employee ${employee.id}`
    );
}

function getProjectId(project: Task["project"]): number | null {
    if (project === null || project === undefined) return null;

    if (typeof project === "object") {
        const id = Number(project.id);
        return Number.isFinite(id) && id > 0 ? id : null;
    }

    const id = Number(project);
    return Number.isFinite(id) && id > 0 ? id : null;
}

function getTeamMemberIds(project: Project): number[] {
    if (!Array.isArray(project.team_members)) return [];

    return project.team_members
        .map((member) => {
            if (typeof member === "object" && member !== null) {
                return Number(member.id);
            }

            return Number(member);
        })
        .filter((id) => Number.isFinite(id) && id > 0);
}

function CoinManagement() {
    const navigate = useNavigate();

    const [employees, setEmployees] = useState<Employee[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);

    const [additionalCoins, setAdditionalCoins] = useState<
        Record<number, string>
    >({});
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState("");
    const [approvingTask, setApprovingTask] = useState<number | null>(null);
    const [searchTerm, setSearchTerm] = useState("");

    const loadData = async () => {
        try {
            setLoading(true);
            setMessage("");

            const [employeeResponse, projectResponse, taskResponse] =
                await Promise.all([
                    fetch(API_URLS.EMPLOYEES, {
                        headers: getAuthHeaders(),
                    }),
                    fetch(API_URLS.PROJECTS, {
                        headers: getAuthHeaders(),
                    }),
                    fetch(API_URLS.TASKS, {
                        headers: getAuthHeaders(),
                    }),
                ]);

            const [employeeData, projectData, taskData] = await Promise.all([
                employeeResponse.json(),
                projectResponse.json(),
                taskResponse.json(),
            ]);

            if (!employeeResponse.ok) {
                throw new Error(
                    employeeData.error || "Unable to load employees."
                );
            }

            if (!projectResponse.ok) {
                throw new Error(
                    projectData.error || "Unable to load projects."
                );
            }

            if (!taskResponse.ok) {
                throw new Error(
                    taskData.error || "Unable to load tasks."
                );
            }

            setEmployees(getArray<Employee>(employeeData));
            setProjects(getArray<Project>(projectData));
            setTasks(getArray<Task>(taskData));
        } catch (error) {
            console.error("Coin Management loading error:", error);
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to load coin management details."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const pendingTasks = useMemo(
        () =>
            tasks.filter(
                (task) =>
                    task.parent_task === null &&
                    task.status === "REVIEWING"
            ),
        [tasks]
    );

    const employeeSummaries = useMemo<EmployeeSummary[]>(() => {
        return employees
            .filter((employee) =>
                Number.isFinite(Number(employee.id))
            )
            .map((employee) => {
                const employeeId = Number(employee.id);

                const employeeTasks = tasks.filter(
                    (task) => Number(task.assigned_to) === employeeId
                );

                // Only parent tasks contribute to the employee's coin total.
                const totalCoins = employeeTasks.reduce((total, task) => {
                    if (task.parent_task !== null) return total;

                    return (
                        total +
                        Math.max(0, Number(task.coin_reward || 0))
                    );
                }, 0);

                const projectIdsFromTasks = employeeTasks
                    .map((task) => getProjectId(task.project))
                    .filter((id): id is number => id !== null);

                const projectIdsFromMembership = projects
                    .filter((project) =>
                        getTeamMemberIds(project).includes(employeeId)
                    )
                    .map((project) => Number(project.id));

                const allProjectIds = new Set([
                    ...projectIdsFromTasks,
                    ...projectIdsFromMembership,
                ]);

                return {
                    id: employeeId,
                    name: getEmployeeName(employee),
                    username:
                        employee.username ||
                        employee.user?.username ||
                        "",
                    employeeCode: employee.employee_id || "",
                    totalCoins,
                    projectCount: allProjectIds.size,
                    taskCount: employeeTasks.length,
                };
            })
            .sort((a, b) => {
                if (b.totalCoins !== a.totalCoins) {
                    return b.totalCoins - a.totalCoins;
                }

                return a.name.localeCompare(b.name);
            });
    }, [employees, projects, tasks]);

    const filteredEmployees = employeeSummaries.filter((employee) => {
        const search = searchTerm.trim().toLowerCase();

        return (
            employee.name.toLowerCase().includes(search) ||
            employee.username.toLowerCase().includes(search) ||
            employee.employeeCode.toLowerCase().includes(search)
        );
    });

    const handleAdditionalCoinsChange = (
        taskId: number,
        value: string
    ) => {
        setAdditionalCoins((previous) => ({
            ...previous,
            [taskId]: value,
        }));
    };

    const handleApproveTask = async (taskId: number) => {
        const rawExtraCoins = additionalCoins[taskId] ?? "0";
        const extraCoins = Number(rawExtraCoins);

        if (
            rawExtraCoins.trim() === "" ||
            !Number.isSafeInteger(extraCoins) ||
            extraCoins < 0
        ) {
            alert(
                "Additional coins must be a valid non-negative whole number."
            );
            return;
        }

        const totalCoins = 1 + extraCoins;

        if (
            !window.confirm(
                `Accept this task and assign ${totalCoins} coin(s)?`
            )
        ) {
            return;
        }

        try {
            setApprovingTask(taskId);

            const response = await fetch(API_URLS.ASSIGN_COIN(taskId), {
                method: "POST",
                headers: {
                    ...getAuthHeaders(),
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    additional_coins: extraCoins,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                alert(data.error || "Failed to accept the task.");
                return;
            }

            alert(
                data.message ||
                    `${data.coins_assigned} coin(s) assigned successfully.`
            );

            setAdditionalCoins((previous) => {
                const updated = { ...previous };
                delete updated[taskId];
                return updated;
            });

            await loadData();
        } catch (error) {
            console.error(error);
            alert("Unable to connect to the server.");
        } finally {
            setApprovingTask(null);
        }
    };

    return (
        <main className="coin-page">
            <header className="coin-page-header">
                <div>
                    <span className="coin-eyebrow">EMPLOYEE REWARDS</span>
                    <h1>Coin Management</h1>
                    <p>
                        Track employee rewards and recognise completed work.
                    </p>
                </div>
            </header>

            {message && (
                <div className="coin-error-message">{message}</div>
            )}

            <section className="coin-section">
                <div className="coin-section-header">
                    <div>
                        <span className="coin-eyebrow">REWARD DIRECTORY</span>
                        <h2>Employee Coin Summary</h2>
                        <p>
                            Select an employee to view their projects, assigned
                            tasks, and coin rewards.
                        </p>
                    </div>

                    <div className="coin-search-box">
                        <span>⌕</span>
                        <input
                            type="search"
                            placeholder="Search employees..."
                            value={searchTerm}
                            onChange={(event) =>
                                setSearchTerm(event.target.value)
                            }
                        />
                    </div>
                </div>

                {loading ? (
                    <div className="coin-empty-state">
                        Loading employee details...
                    </div>
                ) : filteredEmployees.length === 0 ? (
                    <div className="coin-empty-state">
                        <h3>No employees found</h3>
                        <p>
                            Employee records will appear here once available.
                        </p>
                    </div>
                ) : (
                    <div className="employee-coin-grid">
                        {filteredEmployees.map((employee) => (
                            <button
                                type="button"
                                key={employee.id}
                                className="employee-coin-card"
                                onClick={() =>
                                    navigate(
                                        `/coin-assignment/employee/${employee.id}`
                                    )
                                }
                                aria-label={`View ${employee.name}'s coin details`}
                            >
                                <h3>{employee.name}</h3>

                                <div className="employee-card-reward">
                                    <div>
                                        <span>Total points assigned</span>
                                        <strong>
                                            {employee.totalCoins.toLocaleString(
                                                "en-IN"
                                            )}
                                        </strong>
                                    </div>
                                </div>

                                <p className="employee-card-hint">
                                    Click to view details →
                                </p>
                            </button>
                        ))}
                    </div>
                )}
            </section>

            <section className="coin-section pending-coin-section">
                <div className="coin-section-header">
                    <div>
                        <span className="coin-eyebrow">ACTION REQUIRED</span>
                        <h2>Pending Coin Approvals</h2>
                        <p>
                            Review completed parent tasks and assign their
                            rewards.
                        </p>
                    </div>

                    <span className="pending-count">
                        {pendingTasks.length} Pending
                    </span>
                </div>

                {loading ? (
                    <div className="coin-empty-state">
                        Loading pending approvals...
                    </div>
                ) : pendingTasks.length === 0 ? (
                    <div className="coin-empty-state compact">
                        <h3>All caught up!</h3>
                        <p>
                            There are no parent tasks awaiting coin approval.
                        </p>
                    </div>
                ) : (
                    <div className="pending-task-list">
                        {pendingTasks.map((task) => {
                            const rawExtraCoins =
                                additionalCoins[task.id] ?? "0";
                            const extraCoins = Number(rawExtraCoins);

                            const validExtraCoins =
                                rawExtraCoins.trim() !== "" &&
                                Number.isSafeInteger(extraCoins) &&
                                extraCoins >= 0;

                            return (
                                <article
                                    className="pending-task-card"
                                    key={task.id}
                                >
                                    <div className="pending-task-info">
                                        <span className="pending-task-label">
                                            PARENT TASK
                                        </span>

                                        <h3>
                                            {task.title ||
                                                `Task #${task.id}`}
                                        </h3>

                                        <p>
                                            {task.assigned_to_name ||
                                                task.assigned_to_username ||
                                                `Employee #${task.assigned_to}`}
                                        </p>

                                        <span className="pending-status">
                                            Awaiting approval
                                        </span>
                                    </div>

                                    <div className="pending-base-coins">
                                        <span>Base reward</span>
                                        <strong>✦ 1</strong>
                                    </div>

                                    <div className="pending-extra-input">
                                        <label htmlFor={`coins-${task.id}`}>
                                            Additional coins
                                        </label>
                                        <input
                                            id={`coins-${task.id}`}
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={rawExtraCoins}
                                            onChange={(event) =>
                                                handleAdditionalCoinsChange(
                                                    task.id,
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </div>

                                    <div className="pending-total-coins">
                                        <span>Total reward</span>
                                        <strong>
                                            {validExtraCoins
                                                ? `✦ ${1 + extraCoins}`
                                                : "Invalid"}
                                        </strong>
                                    </div>

                                    <button
                                        type="button"
                                        className="coin-approve-button"
                                        onClick={() =>
                                            handleApproveTask(task.id)
                                        }
                                        disabled={
                                            !validExtraCoins ||
                                            approvingTask === task.id
                                        }
                                    >
                                        {approvingTask === task.id
                                            ? "Approving..."
                                            : "Accept & Assign"}
                                    </button>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>
        </main>
    );
}

export default CoinManagement;
