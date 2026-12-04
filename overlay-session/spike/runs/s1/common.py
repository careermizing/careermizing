import numpy as np, pandas as pd
KS=['K1','K2','K3','K4','K5','K6']
def load():
    return pd.read_csv('measurements.csv')
def fit6(d, dxcol='dx_nm', dycol='dy_nm'):
    """dx = K1 + K3*x + K5*y ; dy = K2 + K4*y + K6*x  (x,y mm; dx,dy nm; K1,K2 nm; K3..K6 nm/mm)"""
    x=d['x_mm'].to_numpy(float); y=d['y_mm'].to_numpy(float); o=np.ones_like(x)
    (k1,k3,k5),*_=np.linalg.lstsq(np.c_[o,x,y], d[dxcol].to_numpy(float), rcond=None)
    (k2,k4,k6),*_=np.linalg.lstsq(np.c_[o,y,x], d[dycol].to_numpy(float), rcond=None)
    return dict(zip(KS,map(float,[k1,k2,k3,k4,k5,k6])))
def model(d,k):
    x=d['x_mm'].to_numpy(float); y=d['y_mm'].to_numpy(float)
    return k['K1']+k['K3']*x+k['K5']*y, k['K2']+k['K4']*y+k['K6']*x
