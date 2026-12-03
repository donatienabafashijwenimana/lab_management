<?php
declare(strict_types=1);
namespace App\Controllers;
use App\Core\{Database,Request,Response,ApiException,Auth};

final class UserController extends Controller {
  public function index(Request $request): void {
    $rows=Database::connection()->query("SELECT id,full_name,email,role,is_active,created_at FROM users ORDER BY full_name")->fetchAll();
    Response::success(['items'=>$rows,'meta'=>['total'=>count($rows)]]);
  }
  public function store(Request $request): void {
    $d=$request->all();
    if(empty($d['full_name'])||empty($d['email'])||empty($d['password'])) throw new ApiException('Name, email and password are required.',422);
    if(!filter_var($d['email'],FILTER_VALIDATE_EMAIL)) throw new ApiException('Invalid email address.',422);
    if(strlen((string)$d['password'])<8) throw new ApiException('Password must be at least 8 characters.',422);
    $role=in_array(($d['role']??'student'),['admin','staff','student'],true)?$d['role']:'student';
    $stmt=Database::connection()->prepare("INSERT INTO users(full_name,email,password_hash,role,is_active) VALUES(?,?,?,?,?)");
    try{$stmt->execute([trim((string)$d['full_name']),strtolower(trim((string)$d['email'])),password_hash((string)$d['password'],PASSWORD_BCRYPT),$role,(int)($d['is_active']??1)]);}
    catch(\PDOException $e){throw new ApiException('This email address is already registered.',409);}
    $this->showRow((int)Database::connection()->lastInsertId());
  }
  public function update(Request $request): void {
    $id=$this->idFrom($request);$d=$request->all();
    $role=in_array(($d['role']??'student'),['admin','staff','student'],true)?$d['role']:'student';
    if(!empty($d['password'])){
      if(strlen((string)$d['password'])<8) throw new ApiException('Password must be at least 8 characters.',422);
      $stmt=Database::connection()->prepare("UPDATE users SET full_name=?,email=?,role=?,is_active=?,password_hash=? WHERE id=?");
      $stmt->execute([trim((string)$d['full_name']),strtolower(trim((string)$d['email'])),$role,(int)($d['is_active']??1),password_hash((string)$d['password'],PASSWORD_BCRYPT),$id]);
    } else {
      $stmt=Database::connection()->prepare("UPDATE users SET full_name=?,email=?,role=?,is_active=? WHERE id=?");
      $stmt->execute([trim((string)$d['full_name']),strtolower(trim((string)$d['email'])),$role,(int)($d['is_active']??1),$id]);
    }
    $this->showRow($id);
  }
  public function destroy(Request $request): void {
    $id=$this->idFrom($request);if($id===Auth::id())throw new ApiException('You cannot delete your own account.',409);
    Database::connection()->prepare("DELETE FROM users WHERE id=?")->execute([$id]);Response::success(null,'User deleted.');
  }
  private function showRow(int $id): never {
    $stmt=Database::connection()->prepare("SELECT id,full_name,email,role,is_active,created_at FROM users WHERE id=?");$stmt->execute([$id]);$row=$stmt->fetch();
    if(!$row)$this->notFound('User');Response::success($row,'User saved.',201);
  }
}
