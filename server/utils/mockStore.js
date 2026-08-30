'use strict';

const mockWorkspace = {
  _id: '650000000000000000000001',
  name: 'Acme Corp',
  createdBy: '650000000000000000000101',
};

const mockUsers = [
  {
    _id: '650000000000000000000101',
    name: 'Alex Admin',
    email: 'admin@acme.com',
    password: 'Admin1234!',
    role: 'ADMIN',
    workspaceId: '650000000000000000000001',
  },
  {
    _id: '650000000000000000000102',
    name: 'Sam Analyst',
    email: 'analyst@acme.com',
    password: 'Analyst1234!',
    role: 'ANALYST',
    workspaceId: '650000000000000000000001',
  },
  {
    _id: '650000000000000000000103',
    name: 'Victor Viewer',
    email: 'viewer@acme.com',
    password: 'Viewer1234!',
    role: 'VIEWER',
    workspaceId: '650000000000000000000001',
  },
];

module.exports = { mockWorkspace, mockUsers };
