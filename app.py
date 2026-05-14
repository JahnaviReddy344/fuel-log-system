from flask import Flask, request, jsonify, render_template, redirect, url_for
from flask_cors import CORS
from flask_jwt_extended import JWTManager, create_access_token, jwt_required, get_jwt_identity
from models import db, FuelLog, User
import os
from datetime import timedelta

app = Flask(__name__)
CORS(app)

# Configuration
db_path = os.path.join(os.path.dirname(__file__), 'database_v2.db')
app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_path}'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['JWT_SECRET_KEY'] = 'super-secret-key' # In production, use an environment variable
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(days=1)

db.init_app(app)
jwt = JWTManager(app)

# Initialize database
with app.app_context():
    # If the database already exists, we might need to recreate it because we added user_id
    # For this demo, we'll just drop and recreate if it's new/modified structure
    # db.drop_all() # Uncomment if you want a clean slate
    db.create_all()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/auth')
def auth_page():
    return render_template('auth.html')

@app.route('/add-log')
def add_log_page():
    return render_template('add_log.html')

# --- AUTH ENDPOINTS ---

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    username = data.get('username')
    email = data.get('email')
    password = data.get('password')

    if User.query.filter_by(username=username).first():
        return jsonify({'error': 'Username already exists'}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Email already registered'}), 400

    new_user = User(username=username, email=email)
    new_user.set_password(password)
    db.session.add(new_user)
    db.session.commit()

    return jsonify({'message': 'User registered successfully'}), 201

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')

    user = User.query.filter_by(username=username).first()
    if user and user.check_password(password):
        access_token = create_access_token(identity=str(user.id))
        return jsonify({'token': access_token, 'user': user.to_dict()}), 200
    
    return jsonify({'error': 'Invalid username or password'}), 401

@app.route('/api/me', methods=['GET'])
@jwt_required()
def get_me():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    return jsonify(user.to_dict())

# --- LOG ENDPOINTS (Updated for Auth) ---

@app.route('/api/logs', methods=['GET'])
@jwt_required()
def get_logs():
    user_id = get_jwt_identity()
    logs = FuelLog.query.filter_by(user_id=user_id).order_by(FuelLog.date.desc()).all()
    return jsonify([log.to_dict() for log in logs])

@app.route('/api/logs', methods=['POST'])
@jwt_required()
def add_log():
    user_id = get_jwt_identity()
    data = request.json
    try:
        new_log = FuelLog(
            date=data.get('date'),
            vehicle_name=data.get('vehicle_name'),
            odometer=float(data.get('odometer')),
            fuel_amount=float(data.get('fuel_amount')),
            price_per_unit=float(data.get('price_per_unit')),
            total_cost=float(data.get('total_cost')),
            notes=data.get('notes', ''),
            user_id=user_id
        )
        db.session.add(new_log)
        db.session.commit()
        return jsonify({'message': 'Log added successfully', 'log': new_log.to_dict()}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 400

@app.route('/api/logs/<int:log_id>', methods=['DELETE'])
@jwt_required()
def delete_log(log_id):
    user_id = get_jwt_identity()
    log = FuelLog.query.filter_by(id=log_id, user_id=user_id).first_or_404()
    db.session.delete(log)
    db.session.commit()
    return jsonify({'message': 'Log deleted successfully'})

@app.route('/api/stats', methods=['GET'])
@jwt_required()
def get_stats():
    user_id = get_jwt_identity()
    logs = FuelLog.query.filter_by(user_id=user_id).all()
    if not logs:
        return jsonify({
            'total_spent': 0,
            'avg_price': 0,
            'total_fuel': 0,
            'log_count': 0
        })

    total_spent = sum(log.total_cost for log in logs)
    total_fuel = sum(log.fuel_amount for log in logs)
    avg_price = total_spent / total_fuel if total_fuel > 0 else 0
    
    return jsonify({
        'total_spent': round(total_spent, 2),
        'avg_price': round(avg_price, 2),
        'total_fuel': round(total_fuel, 2),
        'log_count': len(logs)
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
