import client from './client';

export const getEmissionFactors = (params) => client.get('/api/emission-factors', { params });
export const getEmissionFactorsGrouped = () => client.get('/api/emission-factors/grouped');
