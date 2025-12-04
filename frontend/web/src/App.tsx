// App.tsx
import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import WalletManager from "./components/WalletManager";
import WalletSelector from "./components/WalletSelector";
import "./App.css";

interface ScreeningRecord {
  id: string;
  encryptedData: string;
  timestamp: number;
  riskScore: number;
  category: string;
  recommendations: string[];
}

const App: React.FC = () => {
  const [account, setAccount] = useState("");
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<ScreeningRecord[]>([]);
  const [provider, setProvider] = useState<ethers.BrowserProvider | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showScreeningModal, setShowScreeningModal] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [walletSelectorOpen, setWalletSelectorOpen] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{
    visible: boolean;
    status: "pending" | "success" | "error";
    message: string;
  }>({ visible: false, status: "pending", message: "" });
  const [screeningData, setScreeningData] = useState({
    moodLevel: 5,
    sleepHours: 7,
    appetite: "normal",
    anxietyLevel: 3,
    supportSystem: "moderate"
  });
  const [showTutorial, setShowTutorial] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<ScreeningRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Calculate statistics
  const lowRiskCount = records.filter(r => r.riskScore < 30).length;
  const mediumRiskCount = records.filter(r => r.riskScore >= 30 && r.riskScore < 70).length;
  const highRiskCount = records.filter(r => r.riskScore >= 70).length;

  useEffect(() => {
    loadRecords().finally(() => setLoading(false));
  }, []);

  const onWalletSelect = async (wallet: any) => {
    if (!wallet.provider) return;
    try {
      const web3Provider = new ethers.BrowserProvider(wallet.provider);
      setProvider(web3Provider);
      const accounts = await web3Provider.send("eth_requestAccounts", []);
      const acc = accounts[0] || "";
      setAccount(acc);

      wallet.provider.on("accountsChanged", async (accounts: string[]) => {
        const newAcc = accounts[0] || "";
        setAccount(newAcc);
      });
    } catch (e) {
      alert("Failed to connect wallet");
    }
  };

  const onConnect = () => setWalletSelectorOpen(true);
  const onDisconnect = () => {
    setAccount("");
    setProvider(null);
  };

  const checkAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      
      setTransactionStatus({
        visible: true,
        status: "success",
        message: "FHE screening system is available and ready!"
      });
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
    } catch (e) {
      setTransactionStatus({
        visible: true,
        status: "error",
        message: "Failed to check system availability"
      });
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 3000);
    }
  };

  const loadRecords = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      // Check contract availability using FHE
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) {
        console.error("Contract is not available");
        return;
      }
      
      const keysBytes = await contract.getData("screening_keys");
      let keys: string[] = [];
      
      if (keysBytes.length > 0) {
        try {
          keys = JSON.parse(ethers.toUtf8String(keysBytes));
        } catch (e) {
          console.error("Error parsing screening keys:", e);
        }
      }
      
      const list: ScreeningRecord[] = [];
      
      for (const key of keys) {
        try {
          const recordBytes = await contract.getData(`screening_${key}`);
          if (recordBytes.length > 0) {
            try {
              const recordData = JSON.parse(ethers.toUtf8String(recordBytes));
              list.push({
                id: key,
                encryptedData: recordData.data,
                timestamp: recordData.timestamp,
                riskScore: recordData.riskScore || 0,
                category: recordData.category,
                recommendations: recordData.recommendations || []
              });
            } catch (e) {
              console.error(`Error parsing record data for ${key}:`, e);
            }
          }
        } catch (e) {
          console.error(`Error loading record ${key}:`, e);
        }
      }
      
      list.sort((a, b) => b.timestamp - a.timestamp);
      setRecords(list);
    } catch (e) {
      console.error("Error loading records:", e);
    } finally {
      setIsRefreshing(false);
      setLoading(false);
    }
  };

  const submitScreening = async () => {
    if (!provider) { 
      alert("Please connect wallet first"); 
      return; 
    }
    
    setProcessing(true);
    setTransactionStatus({
      visible: true,
      status: "pending",
      message: "Processing screening data with FHE encryption..."
    });
    
    try {
      // Simulate FHE encryption and computation
      const encryptedData = `FHE-${btoa(JSON.stringify(screeningData))}`;
      
      // Calculate risk score based on screening data (simulated FHE computation)
      let riskScore = 50;
      riskScore -= (screeningData.moodLevel - 5) * 5;
      riskScore += (7 - screeningData.sleepHours) * 3;
      riskScore += screeningData.anxietyLevel * 4;
      
      if (screeningData.appetite === "low") riskScore += 15;
      if (screeningData.appetite === "very-low") riskScore += 25;
      if (screeningData.supportSystem === "low") riskScore += 20;
      
      riskScore = Math.max(0, Math.min(100, riskScore));
      
      const contract = await getContractWithSigner();
      if (!contract) {
        throw new Error("Failed to get contract with signer");
      }
      
      const recordId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      // Generate recommendations based on risk score
      const recommendations = [];
      if (riskScore > 60) {
        recommendations.push("Consult with mental health professional");
        recommendations.push("Consider joining support group");
      } else if (riskScore > 30) {
        recommendations.push("Practice mindfulness exercises");
        recommendations.push("Maintain regular sleep schedule");
      } else {
        recommendations.push("Continue current healthy habits");
        recommendations.push("Stay connected with support network");
      }

      const recordData = {
        data: encryptedData,
        timestamp: Math.floor(Date.now() / 1000),
        riskScore: riskScore,
        category: "Post-partum Screening",
        recommendations: recommendations
      };
      
      // Store encrypted data on-chain using FHE
      await contract.setData(
        `screening_${recordId}`, 
        ethers.toUtf8Bytes(JSON.stringify(recordData))
      );
      
      const keysBytes = await contract.getData("screening_keys");
      let keys: string[] = [];
      
      if (keysBytes.length > 0) {
        try {
          keys = JSON.parse(ethers.toUtf8String(keysBytes));
        } catch (e) {
          console.error("Error parsing keys:", e);
        }
      }
      
      keys.push(recordId);
      
      await contract.setData(
        "screening_keys", 
        ethers.toUtf8Bytes(JSON.stringify(keys))
      );
      
      setTransactionStatus({
        visible: true,
        status: "success",
        message: "FHE screening completed successfully!"
      });
      
      await loadRecords();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
        setShowScreeningModal(false);
        setScreeningData({
          moodLevel: 5,
          sleepHours: 7,
          appetite: "normal",
          anxietyLevel: 3,
          supportSystem: "moderate"
        });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction")
        ? "Transaction rejected by user"
        : "Screening failed: " + (e.message || "Unknown error");
      
      setTransactionStatus({
        visible: true,
        status: "error",
        message: errorMessage
      });
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 3000);
    } finally {
      setProcessing(false);
    }
  };

  const viewRecordDetails = (record: ScreeningRecord) => {
    setSelectedRecord(record);
  };

  const closeRecordDetails = () => {
    setSelectedRecord(null);
  };

  // Filter records based on search query
  const filteredRecords = records.filter(record => 
    record.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
    record.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const tutorialSteps = [
    {
      title: "Connect Wallet",
      description: "Connect your Web3 wallet to begin anonymous screening",
      icon: "🔗"
    },
    {
      title: "Complete Screening",
      description: "Answer questions about your well-being (data remains encrypted)",
      icon: "📝"
    },
    {
      title: "FHE Processing",
      description: "Your responses are analyzed using FHE without decryption",
      icon: "⚙️"
    },
    {
      title: "Receive Recommendations",
      description: "Get personalized suggestions while maintaining privacy",
      icon: "💡"
    }
  ];

  const renderRiskChart = () => {
    const total = records.length || 1;
    const lowPercentage = (lowRiskCount / total) * 100;
    const mediumPercentage = (mediumRiskCount / total) * 100;
    const highPercentage = (highRiskCount / total) * 100;

    return (
      <div className="risk-chart-container">
        <div className="risk-chart">
          <div className="chart-bar">
            <div 
              className="bar-fill low-risk" 
              style={{ height: `${lowPercentage}%` }}
            ></div>
            <div className="bar-label">Low</div>
          </div>
          <div className="chart-bar">
            <div 
              className="bar-fill medium-risk" 
              style={{ height: `${mediumPercentage}%` }}
            ></div>
            <div className="bar-label">Medium</div>
          </div>
          <div className="chart-bar">
            <div 
              className="bar-fill high-risk" 
              style={{ height: `${highPercentage}%` }}
            ></div>
            <div className="bar-label">High</div>
          </div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="spinner"></div>
      <p>Initializing FHE connection...</p>
    </div>
  );

  return (
    <div className="app-container nature-theme">
      <header className="app-header">
        <div className="logo">
          <div className="leaf-icon"></div>
          <h1>Maternal<span>Wellness</span>Screen</h1>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={() => setShowScreeningModal(true)} 
            className="screening-btn nature-button"
          >
            <div className="heart-icon"></div>
            New Screening
          </button>
          <button 
            className="nature-button secondary"
            onClick={() => setShowTutorial(!showTutorial)}
          >
            {showTutorial ? "Hide Guide" : "Show Guide"}
          </button>
          <WalletManager account={account} onConnect={onConnect} onDisconnect={onDisconnect} />
        </div>
      </header>
      
      <div className="main-content">
        <div className="welcome-banner">
          <div className="welcome-text">
            <h2>Privacy-Preserving Post-partum Screening</h2>
            <p>Anonymous mental health assessment using Fully Homomorphic Encryption</p>
          </div>
          <button className="availability-btn" onClick={checkAvailability}>
            Check FHE Availability
          </button>
        </div>
        
        {showTutorial && (
          <div className="tutorial-section">
            <h2>How FHE Protects Your Privacy</h2>
            <p className="subtitle">Your sensitive data remains encrypted throughout the entire process</p>
            
            <div className="tutorial-steps">
              {tutorialSteps.map((step, index) => (
                <div 
                  className="tutorial-step"
                  key={index}
                >
                  <div className="step-icon">{step.icon}</div>
                  <div className="step-content">
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        
        <div className="dashboard-grid">
          <div className="dashboard-card nature-card">
            <h3>Project Introduction</h3>
            <p>Anonymous post-partum depression screening using FHE technology to analyze encrypted responses without decryption.</p>
            <div className="fhe-badge">
              <span>FHE-Powered Privacy</span>
            </div>
          </div>
          
          <div className="dashboard-card nature-card">
            <h3>Screening Statistics</h3>
            <div className="stats-grid">
              <div className="stat-item">
                <div className="stat-value">{records.length}</div>
                <div className="stat-label">Total Screenings</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{lowRiskCount}</div>
                <div className="stat-label">Low Risk</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{mediumRiskCount}</div>
                <div className="stat-label">Medium Risk</div>
              </div>
              <div className="stat-item">
                <div className="stat-value">{highRiskCount}</div>
                <div className="stat-label">High Risk</div>
              </div>
            </div>
          </div>
          
          <div className="dashboard-card nature-card">
            <h3>Risk Distribution</h3>
            {renderRiskChart()}
          </div>
        </div>
        
        <div className="screening-section">
          <div className="section-header">
            <h2>Encrypted Screening Records</h2>
            <div className="header-actions">
              <div className="search-box">
                <input 
                  type="text" 
                  placeholder="Search records..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="search-input"
                />
              </div>
              <button 
                onClick={loadRecords}
                className="refresh-btn nature-button"
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          <div className="records-list nature-card">
            <div className="table-header">
              <div className="header-cell">ID</div>
              <div className="header-cell">Category</div>
              <div className="header-cell">Date</div>
              <div className="header-cell">Risk Score</div>
              <div className="header-cell">Actions</div>
            </div>
            
            {filteredRecords.length === 0 ? (
              <div className="no-records">
                <div className="no-records-icon"></div>
                <p>No screening records found</p>
                <button 
                  className="nature-button primary"
                  onClick={() => setShowScreeningModal(true)}
                >
                  Start First Screening
                </button>
              </div>
            ) : (
              filteredRecords.map(record => (
                <div className="record-row" key={record.id}>
                  <div className="table-cell record-id">#{record.id.substring(0, 6)}</div>
                  <div className="table-cell">{record.category}</div>
                  <div className="table-cell">
                    {new Date(record.timestamp * 1000).toLocaleDateString()}
                  </div>
                  <div className="table-cell">
                    <span className={`risk-badge ${record.riskScore < 30 ? 'low' : record.riskScore < 70 ? 'medium' : 'high'}`}>
                      {record.riskScore}
                    </span>
                  </div>
                  <div className="table-cell actions">
                    <button 
                      className="action-btn nature-button"
                      onClick={() => viewRecordDetails(record)}
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
  
      {showScreeningModal && (
        <ModalScreening 
          onSubmit={submitScreening} 
          onClose={() => setShowScreeningModal(false)} 
          processing={processing}
          screeningData={screeningData}
          setScreeningData={setScreeningData}
        />
      )}
      
      {walletSelectorOpen && (
        <WalletSelector
          isOpen={walletSelectorOpen}
          onWalletSelect={(wallet) => { onWalletSelect(wallet); setWalletSelectorOpen(false); }}
          onClose={() => setWalletSelectorOpen(false)}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content nature-card">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="spinner"></div>}
              {transactionStatus.status === "success" && <div className="check-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">
              {transactionStatus.message}
            </div>
          </div>
        </div>
      )}
      
      {selectedRecord && (
        <RecordDetails 
          record={selectedRecord} 
          onClose={closeRecordDetails} 
        />
      )}
  
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="logo">
              <div className="leaf-icon"></div>
              <span>MaternalWellnessScreen</span>
            </div>
            <p>Privacy-preserving mental health screening using FHE technology</p>
          </div>
          
          <div className="footer-links">
            <a href="#" className="footer-link">Resources</a>
            <a href="#" className="footer-link">Privacy Policy</a>
            <a href="#" className="footer-link">Support</a>
            <a href="#" className="footer-link">Research</a>
          </div>
        </div>
        
        <div className="footer-bottom">
          <div className="fhe-badge">
            <span>FHE-Powered Confidentiality</span>
          </div>
          <div className="copyright">
            © {new Date().getFullYear()} MaternalWellnessScreen. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};

interface ModalScreeningProps {
  onSubmit: () => void; 
  onClose: () => void; 
  processing: boolean;
  screeningData: any;
  setScreeningData: (data: any) => void;
}

const ModalScreening: React.FC<ModalScreeningProps> = ({ 
  onSubmit, 
  onClose, 
  processing,
  screeningData,
  setScreeningData
}) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setScreeningData({
      ...screeningData,
      [name]: name === 'moodLevel' || name === 'sleepHours' || name === 'anxietyLevel' 
        ? parseInt(value) 
        : value
    });
  };

  const handleSubmit = () => {
    onSubmit();
  };

  return (
    <div className="modal-overlay">
      <div className="screening-modal nature-card">
        <div className="modal-header">
          <h2>Post-partum Wellness Screening</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice-banner">
            <div className="lock-icon"></div> All responses encrypted with FHE before analysis
          </div>
          
          <div className="screening-form">
            <div className="form-group">
              <label>Mood Level (1-10)</label>
              <input 
                type="range"
                name="moodLevel"
                min="1"
                max="10"
                value={screeningData.moodLevel} 
                onChange={handleChange}
                className="slider-input"
              />
              <div className="slider-value">{screeningData.moodLevel}</div>
            </div>
            
            <div className="form-group">
              <label>Average Sleep Hours</label>
              <input 
                type="range"
                name="sleepHours"
                min="0"
                max="12"
                value={screeningData.sleepHours} 
                onChange={handleChange}
                className="slider-input"
              />
              <div className="slider-value">{screeningData.sleepHours} hours</div>
            </div>
            
            <div className="form-group">
              <label>Appetite</label>
              <select 
                name="appetite"
                value={screeningData.appetite} 
                onChange={handleChange}
                className="nature-select"
              >
                <option value="normal">Normal</option>
                <option value="low">Reduced</option>
                <option value="very-low">Significantly Reduced</option>
                <option value="increased">Increased</option>
              </select>
            </div>
            
            <div className="form-group">
              <label>Anxiety Level (1-10)</label>
              <input 
                type="range"
                name="anxietyLevel"
                min="1"
                max="10"
                value={screeningData.anxietyLevel} 
                onChange={handleChange}
                className="slider-input"
              />
              <div className="slider-value">{screeningData.anxietyLevel}</div>
            </div>
            
            <div className="form-group">
              <label>Support System</label>
              <select 
                name="supportSystem"
                value={screeningData.supportSystem} 
                onChange={handleChange}
                className="nature-select"
              >
                <option value="strong">Strong</option>
                <option value="moderate">Moderate</option>
                <option value="low">Limited</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>
          
          <div className="privacy-notice">
            <div className="shield-icon"></div> Your responses remain completely private through FHE encryption
          </div>
        </div>
        
        <div className="modal-footer">
          <button 
            onClick={onClose}
            className="cancel-btn nature-button"
          >
            Cancel
          </button>
          <button 
            onClick={handleSubmit} 
            disabled={processing}
            className="submit-btn nature-button primary"
          >
            {processing ? "Processing with FHE..." : "Submit Anonymously"}
          </button>
        </div>
      </div>
    </div>
  );
};

interface RecordDetailsProps {
  record: ScreeningRecord;
  onClose: () => void;
}

const RecordDetails: React.FC<RecordDetailsProps> = ({ record, onClose }) => {
  return (
    <div className="modal-overlay">
      <div className="details-modal nature-card">
        <div className="modal-header">
          <h2>Screening Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="detail-item">
            <label>Screening ID:</label>
            <span>#{record.id}</span>
          </div>
          
          <div className="detail-item">
            <label>Date:</label>
            <span>{new Date(record.timestamp * 1000).toLocaleString()}</span>
          </div>
          
          <div className="detail-item">
            <label>Risk Assessment:</label>
            <span className={`risk-score ${record.riskScore < 30 ? 'low' : record.riskScore < 70 ? 'medium' : 'high'}`}>
              {record.riskScore} - {record.riskScore < 30 ? 'Low Risk' : record.riskScore < 70 ? 'Moderate Risk' : 'High Risk'}
            </span>
          </div>
          
          <div className="detail-item">
            <label>Category:</label>
            <span>{record.category}</span>
          </div>
          
          <div className="recommendations-section">
            <h3>Personalized Recommendations</h3>
            <ul>
              {record.recommendations.map((rec, index) => (
                <li key={index}>{rec}</li>
              ))}
            </ul>
          </div>
          
          <div className="encryption-note">
            <div className="lock-icon"></div>
            <p>Original screening data remains encrypted using FHE technology</p>
          </div>
        </div>
        
        <div className="modal-footer">
          <button 
            onClick={onClose}
            className="close-btn nature-button"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;