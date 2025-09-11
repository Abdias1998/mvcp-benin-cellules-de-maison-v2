import React from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { UserRole } from '../types.ts';
import PastorManagement from './PastorManagement.tsx';
import CellManagement from './CellManagement.tsx';
import DistrictManagement from './DistrictManagement.tsx';

const ManagementPage: React.FC = () => {
    const { user } = useAuth();

    if (!user) {
        return null; // Or a loading/error state
    }

    return (
        <div className="space-y-12">
            <div>
                <h1 className="text-3xl font-bold text-gray-800">Centre de Gestion</h1>
                <p className="text-gray-600 mt-1">Gérez les cellules, les districts, et les pasteurs du ministère.</p>
            </div>

            <section id="cell-management">
                <h2 className="text-2xl font-bold text-gray-800 mb-4 border-b pb-2">Gestion des Cellules</h2>
                <CellManagement user={user} />
            </section>
            
            {user.role === UserRole.NATIONAL_COORDINATOR && (
                <section id="district-management">
                    <h2 className="text-2xl font-bold text-gray-800 mb-4 border-b pb-2">Gestion des Districts</h2>
                    <DistrictManagement />
                </section>
            )}

            {user.role === UserRole.NATIONAL_COORDINATOR && (
                <section id="pastor-management">
                    <h2 className="text-2xl font-bold text-gray-800 mb-4 border-b pb-2">Gestion des Pasteurs</h2>
                    <PastorManagement />
                </section>
            )}
        </div>
    );
};

export default ManagementPage;
