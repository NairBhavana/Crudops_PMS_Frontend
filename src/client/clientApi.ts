
import { BASE_URL } from "../api";

export const CLIENT_API = {
    projects: `${BASE_URL}/projects/client-projects/`,

    projectDetails: (projectId: number | string) =>
        `${BASE_URL}/projects/client-projects/${projectId}/details/`,

    credentials: (projectId: number | string) =>
        `${BASE_URL}/projects/client-projects/${projectId}/credentials/`,

    agreements: (projectId: number | string) =>
        `${BASE_URL}/projects/client-projects/${projectId}/agreements/`,

    accounts: `${BASE_URL}/projects/client-accounts/`,
};
